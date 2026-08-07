'use client';

import type { ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';

import { useComposer } from './create-booking';

/**
 * A free cell of the grid, and the only interactive part of it. It carries the same class
 * and row placement as the plain cell it replaces, so the geometry of the grid is decided in
 * one place and does not depend on whether a slot happens to be bookable.
 */
export function SlotButton({
  day,
  slot,
  edge = false,
  label,
  children,
}: {
  day: number;
  slot: number;
  /** The office window closes at this row's bottom edge, which is drawn as a rule (D25). */
  edge?: boolean;
  label: string;
  children?: ReactNode;
}) {
  const composer = useComposer();

  // No `title`: an OS tooltip is drawn by the browser, in the system font, on the one surface
  // in the product that is otherwise entirely ours. The hover "+" and the cell tint already
  // say the cell is free, and the same string still reaches assistive tech as the name.
  return (
    <button
      className={`schedule-slot schedule-slot--open${edge ? ' schedule-slot--edge' : ''}`}
      style={{ gridRow: slot + 1 }}
      type="button"
      onClick={() => composer?.openSlot(day, slot)}
      aria-label={label}
    >
      <Icon name="plus" size={16} className="schedule-slot__plus" />
      {children}
    </button>
  );
}
