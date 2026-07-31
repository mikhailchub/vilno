import { describe, expect, it } from 'vitest';

import {
  findBannedEnvNames,
  findHttpCalls,
  isConfigScannedPath,
  isServerExecutedPath,
} from '../../scripts/guard-no-self-http.mjs';

describe('findHttpCalls', () => {
  it('accepts a direct service import, which is the only correct path', () => {
    expect(findHttpCalls("import { listRooms } from '@/server/services/rooms';")).toEqual([]);
  });

  it('flags fetch()', () => {
    expect(findHttpCalls("const res = await fetch('/api/rooms');")).toEqual([
      { line: 1, column: 19, label: 'fetch()' },
    ]);
  });

  it('flags node http and third-party clients', () => {
    const text = [
      "import https from 'node:https';",
      "const axios = require('axios');",
      "import { DateTime } from 'luxon';",
    ].join('\n');

    expect(findHttpCalls(text).map((finding) => finding.line)).toEqual([1, 2]);
  });

  it('leaves identifiers that merely contain the word alone', () => {
    expect(findHttpCalls('const prefetched = rooms;')).toEqual([]);
  });
});

describe('findBannedEnvNames', () => {
  it('accepts the variables the project actually has', () => {
    expect(findBannedEnvNames('DATABASE_URL: postgres://vilno@db:5432/vilno')).toEqual([]);
  });

  it('flags a self-address variable in compose or in code', () => {
    expect(findBannedEnvNames('      API_INTERNAL_URL: http://web:3000')).toEqual([
      { line: 1, column: 7, label: 'API_INTERNAL_URL' },
    ]);
    expect(findBannedEnvNames('process.env.NEXT_PUBLIC_API_URL')).toHaveLength(1);
  });

  it('reports every occurrence with 1-based positions', () => {
    const text = ['API_BASE_URL=http://localhost:3000', 'NEXT_PUBLIC_BASE_URL=$API_BASE_URL'].join(
      '\n',
    );

    expect(findBannedEnvNames(text).map((finding) => finding.line)).toEqual([1, 2, 2]);
  });
});

describe('path classification', () => {
  it('treats the server layer, app routes and instrumentation as server-executed', () => {
    expect(isServerExecutedPath('src/server/services/bookings.ts')).toBe(true);
    expect(isServerExecutedPath('src/app/api/bookings/route.ts')).toBe(true);
    expect(isServerExecutedPath('src/instrumentation.ts')).toBe(true);
  });

  it('leaves browser-side code to fetch, which is its job', () => {
    expect(isServerExecutedPath('src/lib/api-client.ts')).toBe(false);
    expect(isServerExecutedPath('src/components/booking/form.tsx')).toBe(false);
  });

  it('scans sources and the files that configure the containers', () => {
    expect(isConfigScannedPath('compose.yaml')).toBe(true);
    expect(isConfigScannedPath('.env.example')).toBe(true);
    expect(isConfigScannedPath('src/server/env.ts')).toBe(true);
  });

  it('leaves prose alone, so the rule can be explained in words', () => {
    expect(isConfigScannedPath('README.md')).toBe(false);
    expect(isConfigScannedPath('knowledge/ArchitectureDesign.md')).toBe(false);
  });
});
