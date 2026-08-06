import type { ReactNode } from 'react';

// The closed set of nine, drawn once, in this file. A tenth icon is a design question, not
// an import: the set is small enough that no library is justified, and every library ships a
// house style that is not this one.
//
// Three rules travel with the set. An icon never appears without a text label, the one
// exception being an icon-button that carries an `aria-label`. It is never the only carrier
// of meaning. And it takes `currentColor`, so it inherits the disabled, hover and selected
// state of whatever control it sits in rather than declaring a colour of its own.
//
// Every glyph is drawn in a 24 box at 1.5px, round caps and joins, no fill. `size` moves the
// rendered box — 18px in the verification band, 16px in a 28px grid cell — and never the
// geometry, so the whole set stays one weight.

const GLYPHS = {
  'chevron-left': <path d="M14 6 9 12l5 6" />,
  'chevron-right': <path d="m10 6 5 6-5 6" />,
  plus: <path d="M12 6v12M6 12h12" />,
  close: <path d="m7 7 10 10M17 7 7 17" />,
  check: <path d="M5 12.5 10 17 19 7" />,
  bell: (
    <>
      <path d="M7 17h10l-1.3-2.2V11a3.7 3.7 0 0 0-7.4 0v3.8L7 17Z" />
      <path d="M10.4 19.4a1.9 1.9 0 0 0 3.2 0" />
    </>
  ),
  repeat: (
    <>
      <path d="M6 10h9a3 3 0 0 1 3 3" />
      <path d="M18 14H9a3 3 0 0 1-3-3" />
      <path d="m15 7 3 3-3 3" />
      <path d="m9 17-3-3 3-3" />
    </>
  ),
  alert: (
    <>
      <path d="M12 5 20 19H4Z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="16.6" r=".7" fill="currentColor" stroke="none" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 9h9M17 9h3M4 15h3M11 15h9" />
      <circle cx="15" cy="9" r="2" />
      <circle cx="9" cy="15" r="2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof GLYPHS;

/**
 * Always `aria-hidden`: by the rules above there is a label or an accessible name beside
 * every one of these, so announcing the glyph as well would say the same thing twice.
 */
export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[name]}
    </svg>
  );
}
