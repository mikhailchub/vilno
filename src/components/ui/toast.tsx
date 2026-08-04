'use client';

import { useCallback, useRef, useState } from 'react';

// Every mutation ends in a toast (§9.3): no action in the application is silent. The state
// lives in a hook rather than a global store because the only thing that raises a toast is
// the component that just mutated something, and it is still mounted when the answer lands.

const DISMISS_AFTER_MS = 6000;

export type ToastTone = 'success' | 'danger';

export interface Toast {
  readonly id: number;
  readonly tone: ToastTone;
  readonly message: string;
}

export interface ToastQueue {
  readonly toasts: readonly Toast[];
  push(tone: ToastTone, message: string): void;
  dismiss(id: number): void;
}

export function useToasts(): ToastQueue {
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const lastId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      lastId.current += 1;
      const id = lastId.current;
      setToasts((current) => [...current, { id, tone, message }]);
      window.setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    },
    [dismiss],
  );

  return { toasts, push, dismiss };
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
          <span>{toast.message}</span>
          <button
            className="toast__dismiss"
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={dismissLabel}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  );
}
