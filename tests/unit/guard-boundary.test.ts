import { describe, expect, it } from 'vitest';

import {
  checkFile,
  findImports,
  isClientModule,
  isDomainPath,
  isServerPath,
  isSourcePath,
  resolveSpecifier,
} from '../../scripts/guard-boundary.mjs';

const SERVER_ONLY = "import 'server-only';";

describe('findImports', () => {
  it('finds static imports, re-exports and side-effect imports', () => {
    const text = [
      SERVER_ONLY,
      "import { db } from './client';",
      "export { rooms } from '@/server/db/schema';",
    ].join('\n');

    expect(findImports(text).map((ref) => ref.specifier)).toEqual([
      'server-only',
      './client',
      '@/server/db/schema',
    ]);
  });

  it('finds dynamic imports and require calls', () => {
    const text = ["const { env } = await import('./server/env');", "require('pg');"].join('\n');

    expect(findImports(text).map((ref) => ref.specifier)).toEqual(['./server/env', 'pg']);
  });

  it('reports each specifier once with 1-based positions', () => {
    expect(findImports("import { a } from 'zod';")).toEqual([
      { line: 1, column: 20, specifier: 'zod' },
    ]);
  });

  it('keeps up with an import statement spread over several lines', () => {
    const text = ['import {', '  overlaps,', "} from '@/domain/overlap';"].join('\n');

    expect(findImports(text)).toEqual([{ line: 3, column: 9, specifier: '@/domain/overlap' }]);
  });
});

describe('isClientModule', () => {
  it('accepts the directive after comments and blank lines', () => {
    expect(isClientModule(['// the slot picker needs state', '', "'use client';"].join('\n'))).toBe(
      true,
    );
    expect(isClientModule('"use client"')).toBe(true);
  });

  it('rejects a directive that is not the first statement', () => {
    expect(isClientModule(["import { z } from 'zod';", "'use client';"].join('\n'))).toBe(false);
  });

  it('treats a server component as what it is', () => {
    expect(isClientModule('export default function Page() {}')).toBe(false);
  });
});

describe('resolveSpecifier', () => {
  it('expands the @/ alias to a source path', () => {
    expect(resolveSpecifier('src/components/grid.tsx', '@/server/db/schema')).toBe(
      'src/server/db/schema',
    );
  });

  it('resolves relative specifiers against the importing file', () => {
    expect(resolveSpecifier('src/instrumentation.ts', './server/env')).toBe('src/server/env');
    expect(resolveSpecifier('src/domain/time/office.ts', '../../server/db/schema')).toBe(
      'src/server/db/schema',
    );
  });

  it('reports packages as unresolvable, because they are not ours', () => {
    expect(resolveSpecifier('src/domain/overlap.ts', 'luxon')).toBeNull();
  });
});

describe('path classification', () => {
  it('separates server, domain and other sources', () => {
    expect(isServerPath('src/server/db/schema.ts')).toBe(true);
    expect(isServerPath('src/domain/overlap.ts')).toBe(false);
    expect(isDomainPath('src/domain/time/office.ts')).toBe(true);
  });

  it('scans sources under src/ only', () => {
    expect(isSourcePath('src/app/page.tsx')).toBe(true);
    expect(isSourcePath('scripts/migrate.ts')).toBe(false);
    expect(isSourcePath('src/app/globals.css')).toBe(false);
  });
});

describe('checkFile', () => {
  it('accepts a server module that declares itself server-only', () => {
    const text = [SERVER_ONLY, '', "import { Pool } from 'pg';"].join('\n');

    expect(checkFile('src/server/db/client.ts', text)).toEqual([]);
  });

  it('flags a server module without the directive import', () => {
    const findings = checkFile('src/server/services/rooms.ts', "import { eq } from 'drizzle-orm';");

    expect(findings).toEqual([{ line: 1, column: 1, message: "missing import 'server-only'" }]);
  });

  it('flags a client module reaching into the server layer', () => {
    const text = [
      "'use client';",
      '',
      "import { createBooking } from '@/server/services/bookings';",
    ].join('\n');

    expect(checkFile('src/components/booking/form.tsx', text)).toEqual([
      { line: 3, column: 32, message: "client module imports '@/server/services/bookings'" },
    ]);
  });

  it('flags a client module importing server-only itself', () => {
    const text = ["'use client';", SERVER_ONLY].join('\n');

    expect(checkFile('src/components/grid.tsx', text)).toHaveLength(1);
  });

  it('lets a server component import the server layer', () => {
    const text = "import { listRooms } from '@/server/services/rooms';";

    expect(checkFile('src/app/(app)/rooms/[roomId]/page.tsx', text)).toEqual([]);
  });

  it('lets both sides import the domain layer', () => {
    const client = ["'use client';", "import { buildWeekGrid } from '@/domain/time';"].join('\n');

    expect(checkFile('src/components/schedule/grid.tsx', client)).toEqual([]);
    expect(checkFile('src/server/services/bookings.ts', [SERVER_ONLY, client].join('\n'))).toEqual(
      [],
    );
  });

  it('keeps the domain layer free of the server layer', () => {
    const text = "import { db } from '../server/db/client';";

    expect(checkFile('src/domain/booking-rules.ts', text)).toEqual([
      { line: 1, column: 21, message: "domain module imports '../server/db/client'" },
    ]);
  });

  it('keeps the domain layer free of the database driver and of React', () => {
    const text = [
      "import { sql } from 'drizzle-orm';",
      "import { useMemo } from 'react';",
      "import { DateTime } from 'luxon';",
    ].join('\n');

    expect(checkFile('src/domain/time/grid.ts', text).map((finding) => finding.line)).toEqual([
      1, 2,
    ]);
  });
});
