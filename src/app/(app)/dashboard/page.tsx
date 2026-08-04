import { requirePageUser } from '@/server/http/require-user';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function DashboardPage() {
  const user = await requirePageUser();
  return (
    <main className="dashboard-shell">
      <p className="eyebrow">Session active</p>
      <h1>Welcome, {user.name}</h1>
      <p>Your meeting rooms will appear here in the next increment.</p>
    </main>
  );
}
