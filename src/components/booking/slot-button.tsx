'use client';

import type { ReactNode } from 'react';

import { useComposer } from './create-booking';

/**
 * A free cell of the grid, and the only interactive part of it. It carries the same class
 * and row placement as the plain cell it replaces, so the geometry of the grid is decided in
 * one place and does not depend on whether a slot happens to be bookable.
 */
export function SlotButton({
  day,
  slot,
  label,
  children,
}: {
  day: number;
  slot: number;
  label: string;
  children?: ReactNode;
}) {
  const composer = useComposer();

  return (
    <button
      className="schedule-slot schedule-slot--open"
      style={{ gridRow: slot + 1 }}
      type="button"
      onClick={() => composer?.openSlot(day, slot)}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
