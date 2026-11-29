import { tr } from "@/i18n/tr";
import type { CalendarCell } from "@/lib/gamification";
import { formatIsoDate } from "@/lib/time";

const T = tr.me;

// Renk koyuluğu XP'ye göre (SPEC 6). Yeşil "bildim" anlamına ayrıldığı için vurgu rengi kullanılır.
const LEVEL_CLASS = ["bg-border", "bg-accent/25", "bg-accent/50", "bg-accent/75", "bg-accent"] as const;

function cellClass(c: CalendarCell): string {
  return c.frozen ? "bg-frozen" : LEVEL_CLASS[c.level];
}

/** GitHub tarzı aktivite takvimi: sütunlar hafta (Pzt–Paz), son 12 ay. */
export function ActivityCalendar({ weeks }: { weeks: (CalendarCell | null)[][] }) {
  return (
    <section aria-labelledby="calendar-title" className="space-y-3 rounded-2xl border border-border bg-surface p-5">
      <div>
        <h2 id="calendar-title" className="text-lg font-semibold">
          {T.calendarTitle}
        </h2>
        <p className="text-sm text-muted">{T.calendarHint}</p>
      </div>
      {/* Telefonda yatay kaydırılır; en yeni hafta sağda görünür kalsın diye ters yönde akar. */}
      <div className="flex flex-row-reverse overflow-x-auto pb-1" tabIndex={0} aria-label={T.calendarTitle}>
        <div className="flex gap-[3px]" data-testid="activity-calendar">
          {weeks.map((week, w) => (
            <div key={w} className="flex flex-col gap-[3px]">
              {week.map((cell, d) =>
                cell === null ? (
                  <span key={d} className="size-3" aria-hidden="true" />
                ) : (
                  <span
                    key={d}
                    role="img"
                    data-date={cell.date}
                    data-frozen={cell.frozen ? "true" : undefined}
                    data-level={cell.level}
                    aria-label={
                      cell.frozen
                        ? T.calendarFrozen(formatIsoDate(cell.date))
                        : T.calendarCell(formatIsoDate(cell.date), cell.xp)
                    }
                    title={
                      cell.frozen
                        ? T.calendarFrozen(formatIsoDate(cell.date))
                        : T.calendarCell(formatIsoDate(cell.date), cell.xp)
                    }
                    className={`size-3 rounded-[3px] ${cellClass(cell)}`}
                  />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-1">
          {T.calendarLess}
          {LEVEL_CLASS.map((c) => (
            <span key={c} className={`size-3 rounded-[3px] ${c}`} aria-hidden="true" />
          ))}
          {T.calendarMore}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-3 rounded-[3px] bg-frozen" aria-hidden="true" />
          {T.calendarFrozenLegend}
        </span>
      </div>
    </section>
  );
}
