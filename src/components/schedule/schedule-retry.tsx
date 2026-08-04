'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { scheduleCopy } from './copy';

export function ScheduleRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      className="danger-button"
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? `${scheduleCopy.tryAgain}…` : scheduleCopy.tryAgain}
    </button>
  );
}
