import type { ReactNode } from 'react';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { MyBookingsPanel } from '@/components/my-bookings/panel';
import { MyBookingsErrorState, RowsSkeleton } from '@/components/my-bookings/states';
import { TimezoneSync } from '@/components/timezone-sync';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import { MY_BOOKINGS_SCOPES, type MyBookingsScope } from '@/contracts/my-bookings';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { listMyBookings } from '@/server/services/bookings';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type MyBookingsPageProps = {
  searchParams: Promise<{ tab?: string | string[]; tz?: string | string[] }>;
};

function parseScope(value: string | string[] | undefined): MyBookingsScope {
  return typeof value === 'string' && (MY_BOOKINGS_SCOPES as readonly string[]).includes(value)
    ? (value as MyBookingsScope)
    : 'upcoming';
}

type Actor = Awaited<ReturnType<typeof requirePageUser>>;

async function myBookingsList({
  actor,
  scope,
  userTimeZone,
  locale,
}: {
  actor: Actor;
  scope: MyBookingsScope;
  userTimeZone: string;
  locale: Locale;
}): Promise<ReactNode> {
  try {
    const page = await listMyBookings(actor, { scope, limit: MY_BOOKINGS_PAGE_SIZE_DEFAULT });
    return (
      <MyBookingsPanel
        scope={scope}
        userTimeZone={userTimeZone}
        initialItems={page.items.map((item) => ({
          id: item.id,
          roomId: item.roomId,
          roomNameEn: item.roomNameEn,
          roomNameUk: item.roomNameUk,
          title: item.title,
          startAt: item.startAt.toISOString(),
          endAt: item.endAt.toISOString(),
        }))}
        initialCursor={page.nextCursor}
        locale={locale}
      />
    );
  } catch {
    return <MyBookingsErrorState locale={locale} />;
  }
}

export default async function MyBookingsPage({ searchParams }: MyBookingsPageProps) {
  const actor = await requirePageUser();
  const query = await searchParams;
  const scope = parseScope(query.tab);
  const timeZone = await resolveUserTimeZone(query.tz);
  const locale = await resolveLocale();
  const dict = getDictionary(locale);

  return (
    <main className="my-bookings-page" key={timeZone ?? 'timezone-bootstrap'}>
      <TimezoneSync resolved={timeZone} />

      <header className="my-bookings-heading">
        <div>
          <p className="eyebrow">{dict.myBookings.eyebrow}</p>
          <h1>{dict.myBookings.title}</h1>
        </div>
        <div className="my-bookings-heading__actions">
          <LocaleSwitcher locale={locale} />
          <a className="ghost-button" href="/dashboard">
            {dict.myBookings.backToSchedule}
          </a>
        </div>
      </header>

      <nav className="my-bookings-tabs" aria-label={dict.myBookings.tabsLabel}>
        {MY_BOOKINGS_SCOPES.map((candidate) => (
          <a
            key={candidate}
            className={`my-bookings-tab${candidate === scope ? ' my-bookings-tab--active' : ''}`}
            href={`/my-bookings?tab=${candidate}`}
            aria-current={candidate === scope ? 'page' : undefined}
          >
            {dict.myBookings.tabLabel(candidate)}
          </a>
        ))}
      </nav>

      {timeZone === null ? (
        <RowsSkeleton locale={locale} />
      ) : (
        await myBookingsList({ actor, scope, userTimeZone: timeZone, locale })
      )}
    </main>
  );
}
