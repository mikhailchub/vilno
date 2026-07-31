/** Index access that throws instead of returning undefined, for strict-mode fixtures. */
export function pick<T>(items: readonly T[], index: number): T {
  const item = items.at(index);
  if (item === undefined) {
    throw new Error(`no item at index ${index}`);
  }
  return item;
}
