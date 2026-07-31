#!/usr/bin/env node
// Rejects the server calling the application over HTTP (§2).
//
// The single transport boundary means Server Components and Route Handlers reach a service
// by importing it. A server-side fetch of our own API would be a second, slower path to the
// same code, with its own base URL to configure and its own way to break in Docker — the
// defect this project exists to avoid repeating.
//
// Two checks, because the mistake shows up in two places:
//
//   1. no HTTP client in server-executed modules — no fetch(), no http/https, no axios;
//   2. no self-address environment variable anywhere it could take effect. A variable named
//      API_INTERNAL_URL is the shape of the mistake even before code reads it.
//
// Client modules are exempt from the first check: the browser talks to Route Handlers over
// fetch, and that is the intended path.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { isClientModule } from './guard-boundary.mjs';

/** Ways to start an HTTP request, by label. */
export const HTTP_PATTERNS = [
  { pattern: /\bfetch\s*\(/g, label: 'fetch()' },
  {
    pattern: /\bfrom\s*['"](?:node:)?(?:http|https|axios|undici|node-fetch|got)['"]/g,
    label: 'HTTP client import',
  },
  {
    pattern: /\brequire\s*\(\s*['"](?:node:)?(?:http|https|axios|undici|node-fetch|got)['"]/g,
    label: 'HTTP client import',
  },
];

/** Environment variables that would point the application at itself. */
export const BANNED_ENV_NAMES = [
  'API_INTERNAL_URL',
  'API_BASE_URL',
  'NEXT_PUBLIC_API_URL',
  'NEXT_PUBLIC_API_BASE_URL',
  'NEXT_PUBLIC_BASE_URL',
  'NEXT_PUBLIC_SITE_URL',
];

/** Files that carry configuration into the running containers. */
const CONFIG_FILES = [
  'compose.yaml',
  'compose.override.yaml.example',
  'Dockerfile',
  '.env.example',
  '.env.local.example',
];

/**
 * @typedef {{ line: number, column: number, label: string }} Finding
 */

/**
 * Locates every way of starting an HTTP request in a piece of source text.
 *
 * Lines and columns are 1-based.
 *
 * @param {string} text
 * @returns {Finding[]}
 */
export function findHttpCalls(text) {
  /** @type {Finding[]} */
  const findings = [];

  text.split('\n').forEach((line, lineIndex) => {
    for (const { pattern, label } of HTTP_PATTERNS) {
      for (const match of line.matchAll(pattern)) {
        findings.push({ line: lineIndex + 1, column: match.index + 1, label });
      }
    }
  });

  return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

/**
 * Locates mentions of the banned self-address variables.
 *
 * @param {string} text
 * @returns {Finding[]}
 */
export function findBannedEnvNames(text) {
  /** @type {Finding[]} */
  const findings = [];

  text.split('\n').forEach((line, lineIndex) => {
    for (const name of BANNED_ENV_NAMES) {
      let from = 0;
      for (;;) {
        const index = line.indexOf(name, from);
        if (index === -1) break;
        findings.push({ line: lineIndex + 1, column: index + 1, label: name });
        from = index + name.length;
      }
    }
  });

  return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

/**
 * Modules that run on the server: the server layer itself, everything under app/ that is
 * not a client module, and the instrumentation hook. Components and lib/ are the browser's
 * side of the boundary and fetch there is the point.
 *
 * @param {string} path
 * @returns {boolean}
 */
export function isServerExecutedPath(path) {
  return (
    /\.(?:ts|tsx|mts)$/.test(path) &&
    (path.startsWith('src/server/') ||
      path.startsWith('src/app/') ||
      path === 'src/instrumentation.ts')
  );
}

/**
 * Where a self-address variable could actually take effect: sources and the files that hand
 * environment to the containers. Prose is excluded on purpose — the README and the
 * architecture document have to be able to name the variable to explain why it is absent.
 *
 * @param {string} path
 * @returns {boolean}
 */
export function isConfigScannedPath(path) {
  return path.startsWith('src/') || CONFIG_FILES.includes(path);
}

/** @returns {string[]} paths of files tracked by git, relative to the repository root */
function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter((path) => path.length > 0);
}

function main() {
  const files = trackedFiles().filter(
    (path) => isServerExecutedPath(path) || isConfigScannedPath(path),
  );
  /** @type {string[]} */
  const problems = [];
  let scanned = 0;

  for (const path of files) {
    let contents;
    try {
      contents = readFileSync(path, 'utf8');
    } catch {
      // Tracked but absent from the working tree, e.g. mid-rebase. Nothing to scan.
      continue;
    }

    scanned += 1;

    if (isServerExecutedPath(path) && !isClientModule(contents)) {
      for (const finding of findHttpCalls(contents)) {
        problems.push(`${path}:${finding.line}:${finding.column}  ${finding.label} on the server`);
      }
    }

    if (isConfigScannedPath(path)) {
      for (const finding of findBannedEnvNames(contents)) {
        problems.push(`${path}:${finding.line}:${finding.column}  ${finding.label}`);
      }
    }
  }

  if (problems.length > 0) {
    console.error('guard-no-self-http: the server is talking to itself over HTTP\n');
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(
      `\n${problems.length} occurrence(s). Server code reaches a service by importing it, ` +
        'so the application never needs its own address.',
    );
    process.exitCode = 1;
    return;
  }

  console.log(`guard-no-self-http: ${scanned} file(s) clean`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
