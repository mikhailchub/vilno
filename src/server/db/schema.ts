import 'server-only';

import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { NotificationPayload } from '@/contracts/notifications';

// The query builder's view of the schema: columns only. The applied truth is the SQL in
// drizzle/, which also carries the constraints, indexes and the exclusion constraint that
// has no declarative form here — repeating them would create a second copy of a fact that
// nothing enforces. tests/unit/db-schema.test.ts compares the two on every run.

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Normalised form only: lower case, trimmed (users_email_norm). */
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  /** NULL means the address has not been confirmed. */
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Stable key the seed upserts on. */
  slug: text('slug').notNull(),
  nameEn: text('name_en').notNull(),
  nameUk: text('name_uk').notNull(),
  floor: integer('floor').notNull(),
  capacity: integer('capacity').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bookings = pgTable('bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  roomId: uuid('room_id').notNull(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  /** Half-open interval [startAt, endAt): touching bookings do not conflict (§5). */
  startAt: timestamp('start_at', { withTimezone: true }).notNull(),
  endAt: timestamp('end_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Bonus 6. The token is stored as issued rather than as a digest, because the dev mode's
// whole job is to show the link on screen; drizzle/0002_email_verification.sql carries the
// reasoning and the limit that comes with it.
export const emailVerificationTokens = pgTable('email_verification_tokens', {
  token: text('token').primaryKey(),
  userId: uuid('user_id').notNull(),
  /** True only for links the reader asked for; the resend limit counts these alone. */
  requested: boolean('requested').notNull().default(false),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  /** NULL until the link has been followed; a token is good for exactly one confirmation. */
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Bonus 7. Both foreign keys cascade, which is where "never after a cancellation" lives;
// drizzle/0003_notifications.sql carries the reasoning and the unique constraint that makes
// a row appear exactly once.
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  /** The reader's own booking, the one about to end. */
  bookingId: uuid('booking_id').notNull(),
  /** The booking that takes the room straight after it. */
  nextBookingId: uuid('next_booking_id').notNull(),
  kind: text('kind').notNull(),
  /** Snapshotted when the row is written, so the panel reads one table and no joins. */
  payload: jsonb('payload').$type<NotificationPayload>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** NULL until the reader has opened it from the panel. */
  readAt: timestamp('read_at', { withTimezone: true }),
});

export type UserRow = typeof users.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
