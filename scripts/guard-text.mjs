#!/usr/bin/env node
// Rejects invisible characters in tracked files.
//
// Two reasons this exists. The first is hygiene: zero-width and bidirectional control
// characters make source read differently to a human than to a compiler, which is the
// Trojan Source class of trick. The second is specific to this project — the requirements
// document carries such characters woven into its words, so any sentence pasted from it
// instead of written afresh drags them into the repository. The requirements ask for those
// passages in one's own words; this script is the mechanical half of that promise.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Code points that must not appear in tracked text, by name. */
export const FORBIDDEN = new Map([
  [0x061c, 'U+061C ARABIC LETTER MARK'],
  [0x200b, 'U+200B ZERO WIDTH SPACE'],
  [0x200c, 'U+200C ZERO WIDTH NON-JOINER'],
  [0x200d, 'U+200D ZERO WIDTH JOINER'],
  [0x200e, 'U+200E LEFT-TO-RIGHT MARK'],
  [0x200f, 'U+200F RIGHT-TO-LEFT MARK'],
  [0x202a, 'U+202A LEFT-TO-RIGHT EMBEDDING'],
  [0x202b, 'U+202B RIGHT-TO-LEFT EMBEDDING'],
  [0x202c, 'U+202C POP DIRECTIONAL FORMATTING'],
  [0x202d, 'U+202D LEFT-TO-RIGHT OVERRIDE'],
  [0x202e, 'U+202E RIGHT-TO-LEFT OVERRIDE'],
  [0x2060, 'U+2060 WORD JOINER'],
  [0x2066, 'U+2066 LEFT-TO-RIGHT ISOLATE'],
  [0x2067, 'U+2067 RIGHT-TO-LEFT ISOLATE'],
  [0x2068, 'U+2068 FIRST STRONG ISOLATE'],
  [0x2069, 'U+2069 POP DIRECTIONAL ISOLATE'],
  [0xfeff, 'U+FEFF ZERO WIDTH NO-BREAK SPACE'],
]);

/**
 * @typedef {{ line: number, column: number, codePoint: number, name: string }} Finding
 */

/**
 * Locates every forbidden character in a piece of text.
 *
 * Lines and columns are 1-based, so the output can be pasted into an editor. All forbidden
 * code points sit in the basic plane, which is why a plain index walk is enough.
 *
 * @param {string} text
 * @returns {Finding[]}
 */
export function findForbiddenChars(text) {
  const findings = [];

  text.split('\n').forEach((line, lineIndex) => {
    for (let index = 0; index < line.length; index += 1) {
      const codePoint = line.charCodeAt(index);
      const name = FORBIDDEN.get(codePoint);

      if (name !== undefined) {
        findings.push({ line: lineIndex + 1, column: index + 1, codePoint, name });
      }
    }
  });

  return findings;
}

/**
 * Files with a NUL byte are treated as binary and left alone — images and fonts are not
 * text and would produce noise rather than findings.
 *
 * @param {Buffer} contents
 * @returns {boolean}
 */
export function isBinary(contents) {
  return contents.includes(0);
}

/** @returns {string[]} paths of files tracked by git, relative to the repository root */
function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter((path) => path.length > 0);
}

function main() {
  const files = trackedFiles();
  /** @type {string[]} */
  const problems = [];
  let scanned = 0;

  for (const path of files) {
    // A path can carry invisible characters too, and that hides a file in plain sight.
    for (const finding of findForbiddenChars(path)) {
      problems.push(`${path}: ${finding.name} in the file name at position ${finding.column}`);
    }

    let contents;
    try {
      contents = readFileSync(path);
    } catch {
      // Tracked but absent from the working tree, e.g. mid-rebase. Nothing to scan.
      continue;
    }

    if (isBinary(contents)) continue;

    scanned += 1;
    for (const finding of findForbiddenChars(contents.toString('utf8'))) {
      problems.push(`${path}:${finding.line}:${finding.column}  ${finding.name}`);
    }
  }

  if (problems.length > 0) {
    console.error('guard-text: invisible characters found\n');
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(
      `\n${problems.length} occurrence(s). Retype the affected text rather than pasting it.`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(`guard-text: ${scanned} text file(s) clean`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
