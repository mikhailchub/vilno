'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import type { Room } from '@/contracts/rooms';

import { scheduleCopy } from './copy';

const STORAGE_KEY = 'vilno:rooms-rail-collapsed';
const CAPACITY_OPTIONS = [4, 6, 8, 10, 12, 20] as const;

type RoomRailProps = {
  rooms: readonly Room[];
  totalRooms: number;
  activeRoomId: string;
  minCapacity?: number;
};

function roomHref(roomId: string, searchParams: URLSearchParams): string {
  const query = searchParams.toString();
  return `/rooms/${roomId}${query.length > 0 ? `?${query}` : ''}`;
}

export function RoomRail({ rooms, totalRooms, activeRoomId, minCapacity }: RoomRailProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [collapsedPreference, setCollapsedPreference] = useState(false);
  const filterActive = minCapacity !== undefined;
  const collapsed = filterActive ? false : collapsedPreference;

  useEffect(() => {
    setCollapsedPreference(localStorage.getItem(STORAGE_KEY) === 'true');
  }, []);

  function toggleCollapsed() {
    if (filterActive) return;
    setCollapsedPreference((current) => {
      const next = !current;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  }

  function setCapacity(value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value === '') next.delete('minCapacity');
    else next.set('minCapacity', value);
    const query = next.toString();
    router.push(`${pathname}${query.length > 0 ? `?${query}` : ''}`);
  }

  return (
    <aside
      className={`room-rail${collapsed ? ' room-rail--collapsed' : ''}`}
      aria-label={scheduleCopy.rooms}
    >
      <div className="room-rail__heading">
        <span className="room-rail__label">{scheduleCopy.rooms}</span>
        <button
          className="icon-button room-rail__toggle"
          type="button"
          onClick={toggleCollapsed}
          disabled={filterActive}
          title={filterActive ? scheduleCopy.collapseBlocked : undefined}
          aria-label={collapsed ? scheduleCopy.expandRooms : scheduleCopy.collapseRooms}
          aria-expanded={!collapsed}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>

      {collapsed ? null : (
        <label className="capacity-filter">
          <span>{scheduleCopy.seats}</span>
          <select
            value={minCapacity?.toString() ?? ''}
            onChange={(event) => setCapacity(event.target.value)}
          >
            <option value="">{scheduleCopy.allCapacities}</option>
            {CAPACITY_OPTIONS.map((capacity) => (
              <option key={capacity} value={capacity}>
                ≥ {capacity}
              </option>
            ))}
          </select>
        </label>
      )}

      <nav className="room-list" aria-label={scheduleCopy.availableRooms}>
        {rooms.map((room) => {
          const meta = scheduleCopy.roomMeta(room.floor, room.capacity);
          return (
            <Link
              className={`room-link${room.id === activeRoomId ? ' room-link--active' : ''}`}
              href={roomHref(room.id, new URLSearchParams(searchParams.toString()))}
              key={room.id}
              title={`${room.nameEn} · ${meta}`}
              aria-label={`${room.nameEn}, ${meta}`}
              aria-current={room.id === activeRoomId ? 'page' : undefined}
            >
              {collapsed ? (
                <span className="room-link__initial" aria-hidden="true">
                  {room.nameEn.slice(0, 1)}
                </span>
              ) : (
                <>
                  <span className="room-link__name">{room.nameEn}</span>
                  <span className="room-link__meta tabular">
                    {room.floor} · {room.capacity}
                  </span>
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {!collapsed && filterActive ? (
        <div className="room-filter-summary">
          {rooms.length === 0 ? (
            <>
              <p>{scheduleCopy.noFilteredRooms(minCapacity)}</p>
              <button type="button" className="text-button" onClick={() => setCapacity('')}>
                {scheduleCopy.clearFilter}
              </button>
            </>
          ) : (
            scheduleCopy.filteredRooms(rooms.length, totalRooms, minCapacity)
          )}
        </div>
      ) : null}
    </aside>
  );
}
