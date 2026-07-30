import { describe, expect, it } from 'vitest';

import { findForbiddenChars, isBinary } from '../../scripts/guard-text.mjs';

// The characters are written as escapes on purpose: the guard scans its own test file, so a
// literal zero-width space here would make the suite fail itself.
const ZERO_WIDTH_SPACE = '\u200B';
const ZERO_WIDTH_NON_JOINER = '\u200C';
const ZERO_WIDTH_JOINER = '\u200D';
const WORD_JOINER = '\u2060';
const ZERO_WIDTH_NO_BREAK_SPACE = '\uFEFF';
const RIGHT_TO_LEFT_OVERRIDE = '\u202E';

describe('findForbiddenChars', () => {
  it('accepts ordinary Latin and Cyrillic text', () => {
    expect(findForbiddenChars('office hours, 09:00-19:00')).toEqual([]);
    expect(findForbiddenChars('бронювання переговорних кімнат')).toEqual([]);
  });

  it('accepts characters that are invisible but meaningful', () => {
    expect(findForbiddenChars('two  spaces\tand a tab\n\nand a blank line')).toEqual([]);
  });

  it.each([
    ['zero width space', ZERO_WIDTH_SPACE, 0x200b],
    ['zero width non-joiner', ZERO_WIDTH_NON_JOINER, 0x200c],
    ['zero width joiner', ZERO_WIDTH_JOINER, 0x200d],
    ['word joiner', WORD_JOINER, 0x2060],
    ['zero width no-break space', ZERO_WIDTH_NO_BREAK_SPACE, 0xfeff],
  ])('flags a %s hidden inside a word', (_name, character, codePoint) => {
    const findings = findForbiddenChars(`бронюван${character}ня`);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.codePoint).toBe(codePoint);
  });

  it('flags bidirectional overrides, which reorder how a line reads', () => {
    expect(findForbiddenChars(`const admin = ${RIGHT_TO_LEFT_OVERRIDE}false;`)).toHaveLength(1);
  });

  it('reports 1-based line and column so the position can be opened in an editor', () => {
    const text = ['first line', 'second line', `ко${ZERO_WIDTH_SPACE}ду`].join('\n');

    expect(findForbiddenChars(text)).toEqual([
      { line: 3, column: 3, codePoint: 0x200b, name: 'U+200B ZERO WIDTH SPACE' },
    ]);
  });

  it('reports every occurrence, not just the first', () => {
    const text = `офі${ZERO_WIDTH_SPACE}су\nтижде${WORD_JOINER}нь`;

    expect(findForbiddenChars(text).map((finding) => finding.line)).toEqual([1, 2]);
  });

  it('leaves a byte order mark at the start of a file to the same rule', () => {
    expect(findForbiddenChars(`${ZERO_WIDTH_NO_BREAK_SPACE}# Heading`)).toHaveLength(1);
  });
});

describe('isBinary', () => {
  it('treats a NUL byte as the mark of a binary file', () => {
    expect(isBinary(Buffer.from([0x50, 0x4e, 0x47, 0x00, 0x0d]))).toBe(true);
  });

  it('leaves text files to be scanned', () => {
    expect(isBinary(Buffer.from('plain text, no NUL', 'utf8'))).toBe(false);
  });
});
