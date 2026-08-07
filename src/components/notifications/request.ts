'use client';

import { notificationPollSchema, type NotificationPollResult } from '@/contracts/notifications';

// The two notification mutations the browser makes. Both fail silently by contract (§9.3 as
// the increment applies it): a poll that errors changes nothing on screen — no error toast,
// no red bell, no retry banner — because the next poll 25 seconds later is the retry, and a
// reader has nothing to do about it in the meantime.

/** `null` means "this poll did not happen"; the caller treats that as no news. */
export async function requestNotificationPoll(): Promise<NotificationPollResult | null> {
  let response: Response;
  try {
    response = await fetch('/api/me/notifications/poll', { method: 'POST' });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const parsed = notificationPollSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/**
 * Marks one notification read. The answer is not waited on for anything the reader sees: the
 * row is opened, the schedule is navigated to, and a 404 here only means the booking was
 * cancelled between the render and the click — which is the same screen either way.
 */
export async function requestNotificationRead(id: string): Promise<void> {
  try {
    await fetch(`/api/me/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
  } catch {
    // Nothing to say and nothing to retry.
  }
}
