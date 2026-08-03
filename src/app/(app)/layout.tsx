import type { ReactNode } from 'react';

import { requirePageUser } from '@/server/http/require-user';

// Every page in this group is behind a session, guarded once here rather than page by page
// (§8). Explicitly dynamic: the guard reads a cookie, and nothing under it may be
// prerendered or cached between users (§2.2).
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requirePageUser();
  return <>{children}</>;
}
