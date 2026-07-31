import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlatCompat } from '@eslint/eslintrc';
import prettier from 'eslint-config-prettier';

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

// Reaching src/server/** from client-side code is the one import that must never compile:
// it would pull the pool and the session secret into the browser bundle.
const SERVER_LAYER = {
  group: ['server-only', '**/server', '**/server/**'],
  message: 'Client-side code reaches the server over fetch, never by importing src/server.',
};

const config = [
  {
    ignores: [
      '.next/**',
      'coverage/**',
      'next-env.d.ts',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // Prettier owns formatting; it goes last so it can switch off stylistic rules.
  prettier,
  {
    rules: {
      // Unused code is a defect, not a note: `npm run lint` runs with --max-warnings=0,
      // and an underscore prefix is the explicit way to say "deliberately unused".
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    // Product code has no clock and constructs no dates; src/domain/time owns both, so a
    // wall time is never interpreted in whatever zone the machine happens to run in.
    // scripts/guard-time.mjs backstops this rule against eslint-disable comments.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'Construct dates only in src/domain/time (fromOfficeLocal, parseIsoInstant).',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Read the clock only through nowUtc() from src/domain/time.',
        },
      ],
    },
  },
  {
    files: ['src/domain/time/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    // Editor-speed half of §2.1: these directories are client-side by convention, so an
    // import of the server layer is wrong there whatever the file's directives say.
    // scripts/guard-boundary.mjs does the precise 'use client' check over every source.
    files: ['src/components/**/*.{ts,tsx}', 'src/lib/**/*.{ts,tsx}', 'src/i18n/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [SERVER_LAYER] }],
    },
  },
  {
    // The domain layer is imported by both sides, so it stays pure: no server modules, no
    // database driver, no React.
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            SERVER_LAYER,
            {
              group: ['pg', 'drizzle-orm', 'drizzle-orm/*', 'react', 'react-dom', 'next/*'],
              message: 'src/domain stays pure: no database driver, no React, no framework.',
            },
          ],
        },
      ],
    },
  },
];

export default config;
