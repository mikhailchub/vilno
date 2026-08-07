'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

import { Icon } from './icon';

// Every mutation ends in a toast (§9.3): no action in the application is silent.
//
// One queue per authenticated screen, held by a provider in the (app) layout rather than by
// whichever component happens to be mutating. Two independent queues would each render their
// own fixed viewport in the same corner, and the verification band and the booking dialog
// can both speak on the same screen.

const DISMISS_AFTER_MS = 6000;

/**
 * Three on screen at once, and a fourth drops the oldest. The queue is shared, so the cap is
 * the screen's rather than any one feature's: a poll that returns four notifications at once
 * would otherwise stack a column of them up the side of the window.
 */
const MAX_VISIBLE = 3;

/** `notice` is not an outcome — it is news arriving unasked, which is what a poll brings. */
export type ToastTone = 'success' | 'warning' | 'danger' | 'notice';

export interface Toast {
  readonly id: number;
  readonly tone: ToastTone;
  readonly message: string;
  /** A second, machine-shaped line under the sentence; only some toasts have one. */
  readonly meta?: string;
}

export interface ToastQueue {
  readonly toasts: readonly Toast[];
  push(tone: ToastTone, message: string, meta?: string): void;
  dismiss(id: number): void;
}

const ToastContext = createContext<ToastQueue | null>(null);

function useQueue(): ToastQueue {
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const lastId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string, meta?: string) => {
      lastId.current += 1;
      const id = lastId.current;
      setToasts((current) => [...current, { id, tone, message, meta }].slice(-MAX_VISIBLE));
      window.setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    },
    [dismiss],
  );

  return { toasts, push, dismiss };
}

export function ToastProvider({
  dismissLabel,
  children,
}: {
  dismissLabel: string;
  children: ReactNode;
}) {
  const queue = useQueue();
  return (
    <ToastContext.Provider value={queue}>
      {children}
      <ToastViewport toasts={queue.toasts} onDismiss={queue.dismiss} dismissLabel={dismissLabel} />
    </ToastContext.Provider>
  );
}

/**
 * The queue for the screen. Nothing a consumer renders depends on it — the viewport belongs
 * to the provider — so a component that uses it produces the same markup on the server and
 * after hydration whatever the context holds.
 */
export function useToasts(): ToastQueue {
  const queue = useContext(ToastContext);
  if (queue === null) {
    throw new Error('useToasts needs a ToastProvider above it');
  }
  return queue;
}

/**
 * The live region is always in the document, empty or not: a container that appears together
 * with its first message is announced inconsistently by screen readers.
 */
export function ToastViewport({
  toasts,
  onDismiss,
  dismissLabel,
}: {
  toasts: readonly Toast[];
  onDismiss: (id: number) => void;
  dismissLabel: string;
}) {
  return (
    <div className="toast-viewport" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div className={`toast toast--${toast.tone}`} key={toast.id}>
          <span>
            {toast.message}
            {toast.meta === undefined ? null : (
              <span className="toast__meta tabular">{toast.meta}</span>
            )}
          </span>
          <button
            className="toast__dismiss"
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={dismissLabel}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
