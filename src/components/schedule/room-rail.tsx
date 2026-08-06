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
  activeRoomId: string;
  minCapacity?: number;
  weekQuery?: string;
  tzQuery?: string;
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
  const { rooms, totalRooms, activeRoomId, minCapacity, weekQuery, tzQuery, locale } = props;
  const dict = getDictionary(locale);
  const [collapsedPreference, setCollapsedPreference] = useState(false);
  const filterActive = minCapacity !== undefined;
  const collapsed = filterActive ? false : collapsedPreference;

  useLayoutEffect(() => {
    const storedValue = localStorage.getItem(STORAGE_KEY);
    // A phone screen has no room to spare for an open rail, so a first-ever visit there
    // starts collapsed; any preference the user has actually chosen — on this device or a
    // wide one synced through the same storage — always wins over the viewport guess.
    const collapsed =
      storedValue === null
        ? window.matchMedia(NARROW_VIEWPORT_QUERY).matches
        : storedValue === 'true';
    setCollapsedPreference(collapsed);
    if (collapsed) document.documentElement.dataset.roomRail = COLLAPSED_ATTRIBUTE;
    else delete document.documentElement.dataset.roomRail;
  }, []);

  function toggleCollapsed() {
    if (filterActive) return;
    setCollapsedPreference((current) => {
      const next = !current;
      localStorage.setItem(STORAGE_KEY, String(next));
      if (next) document.documentElement.dataset.roomRail = COLLAPSED_ATTRIBUTE;
      else delete document.documentElement.dataset.roomRail;
      return next;
    });
  }

  function setCapacity(value: string) {
    const next = roomSearchParams({ weekQuery, tzQuery, minCapacity });
    if (value === '') next.delete('minCapacity');
    else next.set('minCapacity', value);
    const query = next.toString();
    window.location.assign(`/rooms/${activeRoomId}${query.length > 0 ? `?${query}` : ''}`);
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
