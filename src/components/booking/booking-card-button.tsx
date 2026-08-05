'use client';

import type { CSSProperties, ReactNode } from 'react';

import type { CancelTarget } from './cancel-booking';
import { useComposer } from './create-booking';

/**
 * The interactive form of a booking card: only an owner's own, still-cancellable booking
 * renders this instead of the plain, static article the grid otherwise draws (§9.3, "Кнопка
 * скасування лише власнику"). It carries the same class and grid placement as that article,
 * so the two only ever differ in whether the cell can be pressed.
 */
export function BookingCardButton({
  className,
  style,
  label,
  target,
  children,
}: {
  className: string;
  style: CSSProperties;
  label: string;
  target: CancelTarget;
  children?: ReactNode;
}) {
  const composer = useComposer();

  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => composer?.openCancel(target)}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
