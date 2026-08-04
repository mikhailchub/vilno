import { TimezoneSync } from '@/components/timezone-sync';
import { requirePageUser } from '@/server/http/require-user';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DashboardPageProps = {
  searchParams: Promise<{ tz?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await requirePageUser();
  const timeZone = await resolveUserTimeZone((await searchParams).tz);
  return (
    <main className="dashboard-shell">
      <TimezoneSync resolved={timeZone} />
      <p className="eyebrow">Session active</p>
      <h1>Welcome, {user.name}</h1>
      {timeZone === null ? (
        <div
          className="timezone-skeleton"
          data-timezone-state="bootstrap"
          role="status"
          aria-label="Preparing your local schedule"
        >
          <span />
          <span />
          <span />
        </div>
      ) : (
        <p data-timezone-state="resolved">
          Your schedule will use <strong>{timeZone}</strong>.
        </p>
      )}
    </main>
  );
}
