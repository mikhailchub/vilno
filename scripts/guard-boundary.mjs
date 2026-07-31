#!/usr/bin/env node
// Keeps the server/client boundary mechanical (§2.1, §3).
//
// Three invariants, each cheap to check as text and expensive to notice by eye:
//
//   1. every module under src/server/ imports 'server-only', so pulling one into a client
//      component fails the build instead of leaking a pool or a session secret to the browser;
//   2. no module carrying the 'use client' directive imports src/server/;
//   3. src/domain/ stays pure — no server modules, no database driver, no React. That purity
//      is what lets both sides import the domain, the time module in particular.
//
// The ESLint no-restricted-imports rule mirrors invariants 2 and 3 for the editor; this
// script is the mechanical backstop that survives an eslint-disable comment.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import posix from 'node:path/posix';
import { pathToFileURL } from 'node:url';

/** Packages that would make the domain layer impure, by prefix. */
export const IMPURE_PACKAGES = ['server-only', 'pg', 'drizzle-orm', 'react', 'react-dom', 'next'];

// A specifier string is picked up wherever it can pull a module in: static imports and
// re-exports, dynamic import(), bare side-effect imports and require().
const SPECIFIER_PATTERNS = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\bimport\s+['"]([^'"]+)['"]/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

/**
 * @typedef {{ line: number, column: number, specifier: string }} ImportRef
 * @typedef {{ line: number, column: number, message: string }} Finding
 */

/**
 * Collects every module specifier a file pulls in.
 *
 * Lines and columns are 1-based. A multi-line import statement still keeps its `from '…'`
 * on one line, so scanning line by line is enough.
 *
 * @param {string} text
 * @returns {ImportRef[]}
 */
export function findImports(text) {
  /** @type {ImportRef[]} */
  const refs = [];

  text.split('\n').forEach((line, lineIndex) => {
    for (const pattern of SPECIFIER_PATTERNS) {
      for (const match of line.matchAll(pattern)) {
        const column = line.indexOf(match[1], match.index) + 1;
        const already = refs.some((ref) => ref.line === lineIndex + 1 && ref.column === column);
        if (!already) {
          refs.push({ line: lineIndex + 1, column, specifier: match[1] });
        }
      }
    }
  });

  return refs.sort((a, b) => a.line - b.line || a.column - b.column);
}

/**
 * True when the file is a client module: the 'use client' directive has to be the first
 * statement, though comments and blank lines may come before it.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function isClientModule(text) {
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) {
      continue;
    }
    return /^(['"])use client\1;?$/.test(line);
  }
  return false;
}

/**
 * Turns a specifier into a repository-relative path, or null when it names a package.
 *
 * Extensions are left off: paths are only ever compared by prefix here.
 *
 * @param {string} fromPath repository-relative path of the importing file
 * @param {string} specifier
 * @returns {string | null}
 */
export function resolveSpecifier(fromPath, specifier) {
  if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`;
  if (specifier.startsWith('.')) return posix.join(posix.dirname(fromPath), specifier);
  return null;
}

/** @param {string} path @returns {boolean} */
export function isServerPath(path) {
  return path.startsWith('src/server/');
}

/** @param {string} path @returns {boolean} */
export function isDomainPath(path) {
  return path.startsWith('src/domain/');
}

/** @param {string} path @returns {boolean} */
export function isSourcePath(path) {
  return path.startsWith('src/') && /\.(?:ts|tsx|mts|js|jsx|mjs)$/.test(path);
}

/**
 * @param {string} specifier
 * @returns {string | undefined} the impure package the specifier belongs to, if any
 */
function impurePackageOf(specifier) {
  return IMPURE_PACKAGES.find((name) => specifier === name || specifier.startsWith(`${name}/`));
}

/**
 * Applies all three invariants to one file.
 *
 * @param {string} path repository-relative path
 * @param {string} text
 * @returns {Finding[]}
 */
export function checkFile(path, text) {
  /** @type {Finding[]} */
  const findings = [];
  const imports = findImports(text);
  const client = isClientModule(text);

  if (isServerPath(path) && !imports.some((ref) => ref.specifier === 'server-only')) {
    findings.push({ line: 1, column: 1, message: "missing import 'server-only'" });
  }

  for (const ref of imports) {
    const target = resolveSpecifier(path, ref.specifier);
    const reachesServer = target !== null && isServerPath(target);

    if (client && (reachesServer || ref.specifier === 'server-only')) {
      findings.push({
        line: ref.line,
        column: ref.column,
        message: `client module imports '${ref.specifier}'`,
      });
      continue;
    }

    if (isDomainPath(path)) {
      if (reachesServer) {
        findings.push({
          line: ref.line,
          column: ref.column,
          message: `domain module imports '${ref.specifier}'`,
        });
        continue;
      }
      const impure = target === null ? impurePackageOf(ref.specifier) : undefined;
      if (impure !== undefined) {
        findings.push({
          line: ref.line,
          column: ref.column,
          message: `domain module imports '${ref.specifier}', which is not pure`,
        });
      }
    }
  }

  return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

/** @returns {string[]} paths of files tracked by git, relative to the repository root */
function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter((path) => path.length > 0);
}

function main() {
  const files = trackedFiles().filter(isSourcePath);
  /** @type {string[]} */
  const problems = [];

  for (const path of files) {
    let contents;
    try {
      contents = readFileSync(path, 'utf8');
    } catch {
      // Tracked but absent from the working tree, e.g. mid-rebase. Nothing to scan.
      continue;
    }

    for (const finding of checkFile(path, contents)) {
      problems.push(`${path}:${finding.line}:${finding.column}  ${finding.message}`);
    }
  }

  if (problems.length > 0) {
    console.error('guard-boundary: server/client boundary broken\n');
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(
      `\n${problems.length} occurrence(s). Server code stays behind 'server-only', client ` +
        'code reaches it over fetch, and the domain layer imports neither.',
    );
    process.exitCode = 1;
    return;
  }

  console.log(`guard-boundary: ${files.length} source file(s) clean`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
