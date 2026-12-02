import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck } from "@/components/badges/badge-check";
import { DevToolsPanel } from "@/components/dev/dev-tools-panel";
import { PlacementEntry } from "@/components/placement/placement-entry";
import { ActivityCalendar } from "@/components/me/activity-calendar";
import { BadgeShowcase } from "@/components/me/badge-showcase";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { buildActivityCalendar, CALENDAR_WEEKS, daysUntil, estimateFinishDate } from "@/lib/gamification";
import { loadActivityDays, loadBadges, loadWordStats } from "@/lib/gamification-server";
import { loadToday } from "@/lib/study-days";
import { addDays, formatIsoDate, weekStart } from "@/lib/time";

const T = tr.me;

// Ben (SPEC 6, 12): seri, kelime ve NGSL ilerlemesi, IELTS geri sayımı, aktivite takvimi, rozetler.
export default function MePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{T.title}</h1>
      <Suspense fallback={<p className="text-muted">{T.loading}</p>}>
        <MeContent />
      </Suspense>
      <Suspense fallback={null}>
        <PlacementEntry />
      </Suspense>
      <Link
        href="/me/settings"
        className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
      >
        <span>
          <span className="block font-medium">{T.settings}</span>
          <span className="block text-sm text-muted">{T.settingsHint}</span>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
      <Link
        href="/about"
        className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
      >
        <span>
          <span className="block font-medium">{T.about}</span>
          <span className="block text-sm text-muted">{T.aboutHint}</span>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
      <DevToolsPanel />
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium hover:bg-surface-hover"
        >
          {tr.auth.signOut}
        </button>
      </form>
    </div>
  );
}

async function MeContent() {
  const { supabase, userId, now } = await requireUser();
  const today = await loadToday(supabase, userId, now);
  const { date, streak, settings } = today;
  const calendarStart = addDays(weekStart(date), -7 * (CALENDAR_WEEKS - 1));
  const [stats, badges, activity] = await Promise.all([
    loadWordStats(supabase, userId, date),
    loadBadges(supabase, userId),
    loadActivityDays(supabase, userId, calendarStart),
  ]);
  const finish = estimateFinishDate(
    stats.ngslTotal - stats.ngslDone,
    stats.introducedRecently,
    settings.daily_new,
    date,
  );

  return (
    <>
      <BadgeCheck token={`${date}:${today.newBadges.join(",")}`} />
      <section aria-labelledby="stats-title" className="rounded-2xl border border-border bg-surface p-5">
        <h2 id="stats-title" className="sr-only">
          {T.statsTitle}
        </h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={T.streak} value={T.days(streak.current)} testId="stat-streak" />
          <Stat label={T.longest} value={T.days(streak.longest)} testId="stat-longest" />
          <Stat label={T.freezes} value={tr.streakCard.freezesValue(streak.freezesAvailable)} testId="stat-freezes" />
          <Stat label={T.totalXp} value={String(today.totalXp)} hint={T.level(today.level.level)} />
          <Stat label={T.totalWords} value={String(stats.learnedWords)} testId="stat-words" />
          <Stat
            label={T.ngsl}
            value={`%${stats.ngslPercent}`}
            hint={T.ngslValue(stats.ngslPercent, stats.ngslDone, stats.ngslTotal)}
          />
          <Stat label={T.finish} value={finish ? formatIsoDate(finish) : T.finishDone} />
          <IeltsStat target={settings.ielts_target_date} today={date} />
        </dl>
      </section>
      <ActivityCalendar weeks={buildActivityCalendar(activity, date)} />
      <BadgeShowcase earned={badges} />
    </>
  );
}

/** IELTS sayacı (SPEC 6, 9.1): /ielts'e götürür; tarih yoksa "Tarih belirle". */
function IeltsStat({ target, today }: { target: string | null; today: string }) {
  return (
    <div data-testid="stat-ielts">
      <dt className="text-xs text-muted">{T.ielts}</dt>
      <dd>
        <Link href="/ielts" className="text-xl font-semibold tabular-nums text-accent hover:underline">
          {target ? T.ieltsValue(daysUntil(today, target)) : T.ieltsSetDate}
        </Link>
      </dd>
      {target && <dd className="text-xs text-muted">{T.ieltsDate(formatIsoDate(target))}</dd>}
    </div>
  );
}

function Stat({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }) {
  return (
    <div data-testid={testId}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}
