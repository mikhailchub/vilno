'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function ScheduleRetry({ label }: { label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Ghost, not danger: the red is the error panel this button sits in, and the button itself
  // is the safe way forward rather than a second alarm (canon, "Feedback and states").
  return (
    <button
      className="ghost-button"
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? `${label}…` : label}
    </button>
  );
}
