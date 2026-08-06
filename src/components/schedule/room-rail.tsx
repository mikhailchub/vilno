'use client';

import Link from 'next/link';
import { useLayoutEffect, useState } from 'react';

import type { Room } from '@/contracts/rooms';
import type { Locale } from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';

const STORAGE_KEY = 'vilno:rooms-rail-collapsed';
const COLLAPSED_ATTRIBUTE = 'collapsed';
const CAPACITY_OPTIONS = [4, 6, 8, 10, 12, 20] as const;
const NARROW_VIEWPORT_QUERY = '(max-width: 640px)';

type RoomRailProps = {
  rooms: readonly Room[];
  totalRooms: number;
  /** Absent on /my-bookings, which is in the same shell but is not about one room. */
  activeRoomId?: string;
  minCapacity?: number;
  weekQuery?: string;
  tzQuery?: string;
  /** Where changing the capacity filter lands: the reader stays on the page they are on. */
  filterPath: string;
  /** Query the filtered page keeps beyond week and tz, such as the /my-bookings tab. */
  filterParams?: Readonly<Record<string, string>>;
  locale: Locale;
};

function roomSearchParams(query: {
  minCapacity?: number;
  weekQuery?: string;
  tzQuery?: string;
}): URLSearchParams {
  const search = new URLSearchParams();
  if (query.weekQuery !== undefined) search.set('week', query.weekQuery);
  if (query.tzQuery !== undefined) search.set('tz', query.tzQuery);
  if (query.minCapacity !== undefined) search.set('minCapacity', String(query.minCapacity));
  return search;
}

function roomHref(roomId: string, query: RoomRailProps): string {
  const searchParams = roomSearchParams(query);
  const encoded = searchParams.toString();
  return `/rooms/${roomId}${encoded.length > 0 ? `?${encoded}` : ''}`;
}

export function RoomRail(props: RoomRailProps) {
  const {
    rooms,
    totalRooms,
    activeRoomId,
    minCapacity,
    weekQuery,
    tzQuery,
    filterPath,
    filterParams,
    locale,
  } = props;
  const dict = getDictionary(locale);
  const [collapsedPreference, setCollapsedPreference] = useState(false);
  const filterActive = minCapacity !== undefined;
  const collapsed = filterActive ? false : collapsedPreference;

  // A phone has no width to spare for a 250px list of room names beside the grid, so under
  // 640px the rail is collapsed — the stored preference is a wide-screen fact, neither read
  // nor written there (§9.2, D19). Expanding stays available; it is simply the reader's own
  // act each time rather than something carried over from a laptop.
  //
  // The breakpoint is watched, not sampled once: a window dragged narrow has no more room
  // for the rail than a phone does, and one dragged wide again is back where the stored
  // preference applies. Same rule as the week/day switch, which crosses the same boundary.
  useLayoutEffect(() => {
    const narrow = window.matchMedia(NARROW_VIEWPORT_QUERY);
    const sync = () => {
      const collapsed = narrow.matches || localStorage.getItem(STORAGE_KEY) === 'true';
      setCollapsedPreference(collapsed);
      if (collapsed) document.documentElement.dataset.roomRail = COLLAPSED_ATTRIBUTE;
      else delete document.documentElement.dataset.roomRail;
    };
    sync();
    narrow.addEventListener('change', sync);
    return () => narrow.removeEventListener('change', sync);
  }, []);

  function toggleCollapsed() {
    if (filterActive) return;
    setCollapsedPreference((current) => {
      const next = !current;
      if (!window.matchMedia(NARROW_VIEWPORT_QUERY).matches) {
        localStorage.setItem(STORAGE_KEY, String(next));
      }
      if (next) document.documentElement.dataset.roomRail = COLLAPSED_ATTRIBUTE;
      else delete document.documentElement.dataset.roomRail;
      return next;
    });
  }

  function setCapacity(value: string) {
    const next = roomSearchParams({ weekQuery, tzQuery, minCapacity });
    for (const [key, param] of Object.entries(filterParams ?? {})) next.set(key, param);
    if (value === '') next.delete('minCapacity');
    else next.set('minCapacity', value);
    const query = next.toString();
    window.location.assign(`${filterPath}${query.length > 0 ? `?${query}` : ''}`);
  }

  return (
    <aside
      className={`room-rail${collapsed ? ' room-rail--collapsed' : ''}${filterActive ? ' room-rail--filter-active' : ''}`}
      aria-label={dict.schedule.rooms}
    >
      <div className="room-rail__heading">
        <span className="room-rail__label">{dict.schedule.rooms}</span>
        <button
          className="icon-button room-rail__toggle"
          type="button"
          onClick={toggleCollapsed}
          disabled={filterActive}
          title={filterActive ? dict.schedule.collapseBlocked : undefined}
          aria-label={collapsed ? dict.schedule.expandRooms : dict.schedule.collapseRooms}
          aria-expanded={!collapsed}
        >
          <span className="room-rail__toggle-expand" aria-hidden="true">
            »
          </span>
          <span className="room-rail__toggle-collapse" aria-hidden="true">
            «
          </span>
        </button>
      </div>

      {collapsed ? null : (
        <label className="capacity-filter">
          <span>{dict.schedule.seats}</span>
          <select
            value={minCapacity?.toString() ?? ''}
            onChange={(event) => setCapacity(event.target.value)}
          >
            <option value="">{dict.schedule.allCapacities}</option>
            {CAPACITY_OPTIONS.map((capacity) => (
              <option key={capacity} value={capacity}>
                ≥ {capacity}
              </option>
            ))}
          </select>
        </label>
      )}

      <nav className="room-list" aria-label={dict.schedule.availableRooms}>
        {rooms.map((room) => {
          const name = localizedRoomName(room, locale);
          const meta = dict.schedule.roomMeta(room.floor, room.capacity);
          return (
            <Link
              className={`room-link${room.id === activeRoomId ? ' room-link--active' : ''}`}
              href={roomHref(room.id, props)}
              prefetch={false}
              key={room.id}
              title={`${name} · ${meta}`}
              aria-label={`${name}, ${meta}`}
              aria-current={room.id === activeRoomId ? 'page' : undefined}
            >
              <span className="room-link__initial" aria-hidden="true">
                {name.slice(0, 1)}
              </span>
              <span className="room-link__name">{name}</span>
              {/* Three cells, not one run of text: the rule that lays them out needs a box
                  per value to align floors under floors and every dot in one column. */}
              <span className="room-link__meta tabular">
                <span>{room.floor}</span>
                <span>·</span>
                <span>{room.capacity}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      {!collapsed && filterActive ? (
        <div className="room-filter-summary">
          {rooms.length === 0 ? (
            <>
              <p>{dict.schedule.noFilteredRooms(minCapacity)}</p>
              <button type="button" className="text-button" onClick={() => setCapacity('')}>
                {dict.schedule.clearFilter}
              </button>
            </>
          ) : (
            dict.schedule.filteredRooms(rooms.length, totalRooms, minCapacity)
          )}
        </div>
      ) : null}
    </aside>
  );
}
