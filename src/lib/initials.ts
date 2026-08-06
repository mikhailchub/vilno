/**
 * The mark for the account block: initials, never a silhouette. A person glyph says "a
 * user"; initials say which one, and this product already knows the name — it prints it on
 * every booking that is not the reader's own.
 *
 * One letter per word, two at most, so a hyphenated surname stays one letter and nothing
 * ever wraps inside a 28px circle. A name of three words or more gives its first and its
 * last, not its first two: "Odysseus of Ithaca" is OI and "Petro Ivanovych Sydorenko" is PS,
 * where taking them in order would answer OO and PI.
 *
 * `toUpperCase` rather than `toLocaleUpperCase`: the mark is rendered on the server, and a
 * host locale is not something the output may depend on. Cyrillic uppercases the same either
 * way — "Олена Коваленко" gives "ОК" in Cyrillic, not a Latin lookalike.
 */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  const chosen = words.length <= 1 ? words : [words[0], words[words.length - 1]];
  return chosen
    .map((word) => [...(word ?? '')][0] ?? '')
    .join('')
    .toUpperCase();
}
