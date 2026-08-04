import { GridSkeleton } from '@/components/schedule/week-grid';
import { scheduleCopy } from '@/components/schedule/copy';

export default function RoomLoading() {
  return (
    <main className="schedule-page schedule-page--loading">
      <section className="schedule-shell">
        <aside className="room-rail room-rail--loading" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </aside>
        <div className="schedule-main">
          <header className="schedule-heading schedule-heading--loading" aria-hidden="true">
            <span />
            <span />
          </header>
          <GridSkeleton label={scheduleCopy.loadingSchedule} />
        </div>
      </section>
    </main>
  );
}
