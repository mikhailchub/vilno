#!/usr/bin/env node
// Rejects raw clock reads and date construction outside src/domain/time.
//
// The ESLint rule with the same scope catches these in the editor; this script is the
// mechanical backstop that survives an eslint-disable comment, scanning tracked sources as
// plain text. Comments trip it too, and that is deliberate: snippets in comments get pasted.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Patterns whose presence outside the time module is a defect, by label. */
export const FORBIDDEN = [
  { pattern: /\bnew\s+Date\s*\(/g, label: 'new Date()' },
  { pattern: /\bDate\s*\.\s*now\s*\(/g, label: 'Date.now()' },
  { pattern: /\bgetTimezoneOffset\s*\(/g, label: 'getTimezoneOffset()' },
];

/**
 * @typedef {{ line: number, column: number, label: string }} Finding
 */

/**
 * Locates every forbidden time primitive in a piece of source text.
 *
 * Lines and columns are 1-based, so the output can be pasted into an editor.
 *
 * @param {string} text
 * @returns {Finding[]}
 */
export function findTimePrimitives(text) {
  const findings = [];

  text.split('\n').forEach((line, lineIndex) => {
    for (const { pattern, label } of FORBIDDEN) {
      for (const match of line.matchAll(pattern)) {
        findings.push({ line: lineIndex + 1, column: match.index + 1, label });
      }
    }
  });

  return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

/**
 * The time module is the single allowed home of these calls; everything else under src/ is
 * scanned. Tests and scripts build fixture instants freely — they never run in the product,
 * so they sit outside the boundary the guard protects.
 *
 * @param {string} path
 * @returns {boolean}
 */
export function isGuardedPath(path) {
  return (
    path.startsWith('src/') &&
    !path.startsWith('src/domain/time/') &&
    /\.(?:ts|tsx|mts|js|jsx|mjs)$/.test(path)
  );
}

/** @returns {string[]} paths of files tracked by git, relative to the repository root */
function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter((path) => path.length > 0);
}

function main() {
  const files = trackedFiles().filter(isGuardedPath);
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

    for (const finding of findTimePrimitives(contents)) {
      problems.push(`${path}:${finding.line}:${finding.column}  ${finding.label}`);
    }
  }

  if (problems.length > 0) {
    console.error('guard-time: raw time primitives outside src/domain/time\n');
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(
      `\n${problems.length} occurrence(s). Go through nowUtc(), fromOfficeLocal() or ` +
        'parseIsoInstant() from src/domain/time instead.',
    );
    process.exitCode = 1;
    return;
  }

  console.log(`guard-time: ${files.length} source file(s) clean`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
