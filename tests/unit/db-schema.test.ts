import { readFileSync } from 'node:fs';

import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { MAX_SERIES_OCCURRENCES, MIN_SERIES_OCCURRENCES } from '@/contracts/limits';

import {
  bookings,
  bookingSeries,
  emailVerificationTokens,
  notifications,
  rooms,
  users,
} from '@/server/db/schema';

// The migrations are the applied truth and src/server/db/schema.ts is what the query
// builder believes. Nothing in the toolchain generates one from the other, so this test
// does the comparing: a column added to the DDL and forgotten in the schema — or renamed
// on one side only — fails here rather than at the first query against a real database.
// It needs no database of its own, which is what §10 requires of the unit suite.

type SqlColumn = { name: string; type: string; notNull: boolean };

/** Postgres spellings mapped to what Drizzle reports for the same column. */
const SQL_TYPE_ALIASES = new Map([
  ['timestamptz', 'timestamp with time zone'],
  ['timestamp', 'timestamp with time zone'],
]);

/**
 * Pulls the column list out of one CREATE TABLE statement. Table-level CONSTRAINT lines are
 * skipped: they are deliberately absent from the schema module.
 */
function parseCreateTable(sql: string, table: string): SqlColumn[] {
  const start = sql.indexOf(`CREATE TABLE ${table} (`);
  expect(start, `CREATE TABLE ${table} is missing`).toBeGreaterThanOrEqual(0);

  const body = sql.slice(sql.indexOf('(', start) + 1, sql.indexOf('\n);', start));
  const columns: SqlColumn[] = [];

  for (const raw of body.split('\n')) {
    const line = raw.replace(/--.*$/, '').trim();
    if (line === '' || line.startsWith('CONSTRAINT') || !/^[a-z_]+\s+[a-z]/.test(line)) continue;

    const [name, type] = line.replace(/,$/, '').split(/\s+/);
    if (name === undefined || type === undefined) continue;

    columns.push({
      name,
      type: SQL_TYPE_ALIASES.get(type) ?? type,
      notNull: line.includes('NOT NULL') || line.includes('PRIMARY KEY'),
    });
  }

  return columns;
}

/**
 * The columns a later migration bolts onto an existing table, in the order it adds them.
 * A table's shape is the CREATE plus every ALTER since, and the schema module knows only
 * the sum — so the comparison has to add them up too.
 */
function parseAddedColumns(sql: string, table: string): SqlColumn[] {
  const added: SqlColumn[] = [];
  const statements = sql.matchAll(
    new RegExp(`ALTER TABLE ${table}\\s+ADD COLUMN\\s+([a-z_]+)\\s+([a-z]+)([^;]*);`, 'g'),
  );

  for (const [, name, type, tail] of statements) {
    if (name === undefined || type === undefined) continue;
    added.push({
      name,
      type: SQL_TYPE_ALIASES.get(type) ?? type,
      notNull: (tail ?? '').includes('NOT NULL'),
    });
  }

  return added;
}

function schemaColumns(table: Parameters<typeof getTableConfig>[0]): SqlColumn[] {
  return getTableConfig(table).columns.map((column) => ({
    name: column.name,
    type: column.getSQLType(),
    notNull: column.notNull,
  }));
}

const initSql = readFileSync('drizzle/0000_init.sql', 'utf8');
const exclusionSql = readFileSync('drizzle/0001_booking_exclusion.sql', 'utf8');
const verificationSql = readFileSync('drizzle/0002_email_verification.sql', 'utf8');
const notificationsSql = readFileSync('drizzle/0003_notifications.sql', 'utf8');
const seriesSql = readFileSync('drizzle/0004_recurring_bookings.sql', 'utf8');
const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as {
  entries: { idx: number; tag: string }[];
};

describe('drizzle schema against the applied DDL', () => {
  it.each([
    ['users', users],
    ['rooms', rooms],
  ] as const)('%s has the same columns in both places', (name, table) => {
    expect(schemaColumns(table)).toEqual(parseCreateTable(initSql, name));
  });

  it('bookings has the same columns in both places, series column included', () => {
    expect(schemaColumns(bookings)).toEqual([
      ...parseCreateTable(initSql, 'bookings'),
      ...parseAddedColumns(seriesSql, 'bookings'),
    ]);
  });

  it('keeps bookings on half-open timestamptz ranges, which the exclusion constraint needs', () => {
    const columns = schemaColumns(bookings);

    expect(columns).toContainEqual({
      name: 'start_at',
      type: 'timestamp with time zone',
      notNull: true,
    });
    expect(columns).toContainEqual({
      name: 'end_at',
      type: 'timestamp with time zone',
      notNull: true,
    });
  });
});

describe('email verification tokens', () => {
  it('has the same columns in both places', () => {
    expect(schemaColumns(emailVerificationTokens)).toEqual(
      parseCreateTable(verificationSql, 'email_verification_tokens'),
    );
  });

  it('cascades from the user, so an account taking its links with it needs no code', () => {
    expect(verificationSql).toMatch(/REFERENCES users\(id\) ON DELETE CASCADE/);
  });

  it('indexes the newest link per reader, which is what the band and the limit both ask for', () => {
    expect(verificationSql).toContain(
      'CREATE INDEX evt_user_idx ON email_verification_tokens (user_id, created_at DESC)',
    );
  });
});

describe('notifications', () => {
  it('has the same columns in both places', () => {
    expect(schemaColumns(notifications)).toEqual(
      parseCreateTable(notificationsSql, 'notifications'),
    );
  });

  // The two guarantees of §14, no. 7 are in the DDL and nowhere else, so this is where they
  // are checked: one row per pair however many tabs poll at once, and no row outliving
  // either of the bookings it is about.
  it('cascades from both bookings, which is what a cancellation relies on', () => {
    expect(notificationsSql).toMatch(
      /booking_id\s+uuid NOT NULL REFERENCES bookings\(id\)\s+ON DELETE CASCADE/,
    );
    expect(notificationsSql).toMatch(
      /next_booking_id uuid NOT NULL REFERENCES bookings\(id\)\s+ON DELETE CASCADE/,
    );
  });

  it('lets one pair be notified about exactly once', () => {
    expect(notificationsSql).toContain(
      'CONSTRAINT notifications_once UNIQUE (booking_id, next_booking_id, kind)',
    );
  });

  it("indexes the reader's own notifications newest first, which is what the panel reads", () => {
    expect(notificationsSql).toContain(
      'CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC)',
    );
  });
});

describe('booking series', () => {
  it('has the same columns in both places', () => {
    expect(schemaColumns(bookingSeries)).toEqual(parseCreateTable(seriesSql, 'booking_series'));
  });

  // The anchor is a date and two wall-clock minutes rather than two instants: that is what
  // keeps "every Tuesday at 10:00" at 10:00 across a daylight-saving change (§14, no. 8).
  it('anchors the series in the office calendar, not in instants', () => {
    expect(seriesSql).toMatch(/first_office_date date NOT NULL/);
    expect(seriesSql).toMatch(/office_start_min\s+smallint NOT NULL/);
    expect(seriesSql).toMatch(/office_end_min\s+smallint NOT NULL/);
  });

  it('bounds the occurrence count in the database as well as in the contract', () => {
    expect(seriesSql).toContain('CHECK (occurrences BETWEEN 2 AND 12)');
    expect(MIN_SERIES_OCCURRENCES).toBe(2);
    expect(MAX_SERIES_OCCURRENCES).toBe(12);
  });

  it('cascades to the occurrences, so a series never outlives what it created', () => {
    expect(seriesSql).toMatch(
      /ADD COLUMN series_id uuid REFERENCES booking_series\(id\) ON DELETE CASCADE/,
    );
  });

  it('indexes the occurrences of one series in start order, which both scopes read', () => {
    expect(seriesSql).toContain(
      'CREATE INDEX bookings_series_start_idx ON bookings (series_id, start_at)',
    );
  });
});

describe('booking exclusion constraint', () => {
  it('excludes overlapping ranges per room using gist', () => {
    expect(exclusionSql).toContain('bookings_no_overlap');
    expect(exclusionSql).toMatch(/EXCLUDE USING gist \(room_id WITH =/);
  });

  it("bounds the range as '[)', so touching bookings agree with overlaps()", () => {
    expect(exclusionSql).toContain("tstzrange(start_at, end_at, '[)') WITH &&");
  });
});

describe('migration journal', () => {
  it('lists every migration file in order, so none is silently skipped', () => {
    expect(journal.entries.map((entry) => entry.idx)).toEqual(
      journal.entries.map((_entry, index) => index),
    );

    for (const entry of journal.entries) {
      expect(() => readFileSync(`drizzle/${entry.tag}.sql`, 'utf8')).not.toThrow();
    }
  });

  it('starts with the core schema', () => {
    expect(journal.entries[0]?.tag).toBe('0000_init');
  });
});
