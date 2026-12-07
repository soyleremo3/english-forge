import Link from "next/link";
import { Suspense } from "react";
import { ExtraGroupButton } from "@/components/de/extra-group-button";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getDePlacementStatus } from "@/lib/de/de-placement-server";
import { loadGermanHome, loadLessonProgress } from "@/lib/de/de-server";
import { DE_LESSONS } from "@/lib/de/grammar";
import { DE_EXERCISE_KINDS, DE_EXERCISE_MIN_WORDS } from "@/lib/de/exercises";
import { GOETHE_LEVEL_HOURS, type LevelEta, levelEtas, scenarioEtas, totalHours } from "@/lib/de/plan";
import { learnedCount } from "@/lib/study/new-words-plan";
import { formatIsoDate } from "@/lib/time";

const t = tr.german;

// Almanca ana ekranı (docs/DE_SPEC.md 9, 11): bugünün görevi, alıştırmalar, "Biraz daha çalış", plan ve süre tahmini.
async function GermanHomeContent() {
  const { supabase, userId, now } = await requireUser();
  const [home, lessons, placement] = await Promise.all([
    loadGermanHome(supabase, userId, now),
    loadLessonProgress(supabase, userId),
    getDePlacementStatus(supabase, userId),
  ]);
  const lessonsDone = DE_LESSONS.filter((l) => lessons.get(l.id)?.completed).length;
  const links = [
    { href: "/german/grammar", id: "grammar", title: t.links.grammar, hint: t.links.grammarHint(lessonsDone, DE_LESSONS.length) },
    {
      href: "/german/placement",
      id: "placement",
      title: t.links.placement,
      hint: t.links.placementHint(placement.completed, placement.nextPage, placement.pages),
    },
    { href: "/german/resources", id: "resources", title: t.links.resources, hint: t.links.resourcesHint },
  ];
  const plan = home.progress.plan;
  const groupCount = plan?.groups.length ?? 0;
  const totalMinutes = home.minutes.total;

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <Link href="/study" className="text-sm text-accent">
          ← {t.backStudy}
        </Link>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5" data-testid="de-today">
        <h2 className="text-lg font-semibold">{t.todayTitle}</h2>
        <p className={home.done ? "font-medium text-success" : "text-sm text-muted"} data-testid="de-task-state" data-done={home.done}>
          {home.done ? t.taskDone : t.taskOpen}
        </p>
        <ul className="space-y-0.5 text-sm">
          <li>{t.newLine(plan ? learnedCount(plan) : 0, home.planSize)}</li>
          <li>{t.reviewLine(home.progress.reviewsDone, home.ctx.dueCount, home.ctx.reviewCap)}</li>
          <li>{t.practiceLine(home.progress.practiced)}</li>
          <li>{t.minutesLine(home.minutes.today)}</li>
          {home.progress.extraXp > 0 && <li>{t.xpLine(home.progress.extraXp)}</li>}
        </ul>
        <div className="grid gap-2 sm:grid-cols-2">
          {home.nextGroupIndex !== null ? (
            <Link
              href={`/german/learn?g=${home.nextGroupIndex}`}
              className="rounded-xl bg-accent px-4 py-2 text-center font-medium text-white"
              data-testid="de-learn"
            >
              {t.learnButton(home.nextGroupIndex + 1, groupCount)}
            </Link>
          ) : (
            <span className="rounded-xl border border-border px-4 py-2 text-center text-muted">{t.learnDone}</span>
          )}
          <Link
            href="/german/review"
            className="rounded-xl border border-border px-4 py-2 text-center font-medium hover:bg-surface-hover"
            data-testid="de-review"
          >
            {t.reviewButton(home.ctx.dueCount)}
          </Link>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.practiceTitle}</h2>
        <ul className="grid gap-2 sm:grid-cols-3">
          {DE_EXERCISE_KINDS.map((kind) => (
            <li key={kind}>
              {home.practice[kind] ? (
                <Link
                  href={`/german/practice?kind=${kind}`}
                  className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
                  data-testid={`de-practice-${kind}`}
                >
                  <span className="block font-medium">{t.kinds[kind].title}</span>
                  <span className="block text-sm text-muted">{t.kinds[kind].hint}</span>
                </Link>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-4 text-muted" data-testid={`de-practice-${kind}-locked`}>
                  <span className="block font-medium">{t.kinds[kind].title}</span>
                  <span className="block text-sm">{t.practiceLocked(DE_EXERCISE_MIN_WORDS[kind])}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.links.title}</h2>
        <ul className="grid gap-2 sm:grid-cols-3">
          {links.map((l) => (
            <li key={l.id}>
              <Link href={l.href} className="block h-full rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover" data-testid={`de-link-${l.id}`}>
                <span className="block font-medium">{l.title}</span>
                <span className="block text-sm text-muted">{l.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {home.done && (
        <section className="space-y-2" data-testid="de-more">
          <h2 className="text-lg font-semibold">{t.moreTitle}</h2>
          <p className="text-sm text-muted">{t.moreIntro}</p>
          {home.extra.nextGroupIndex !== null ? (
            <Link
              href={`/german/learn?extra=1&g=${home.extra.nextGroupIndex}`}
              className="block rounded-xl border border-border bg-surface p-4 font-medium hover:bg-surface-hover"
            >
              {t.moreContinueGroup}
            </Link>
          ) : home.extra.remainingNew > 0 ? (
            <>
              <ExtraGroupButton label={t.moreNewGroup(Math.min(home.extra.remainingNew, 5))} />
              <p className="text-xs text-muted">{t.moreTomorrow(home.extra.tomorrowDue, home.extra.load.min, home.extra.load.max)}</p>
            </>
          ) : (
            <p className="text-sm text-muted">{t.moreNoNew}</p>
          )}
          <Link
            href="/german/practice?kind=review"
            className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
            data-testid="de-practice-review"
          >
            <span className="block font-medium">{t.kinds.review.title}</span>
            <span className="block text-sm text-muted">{t.kinds.review.hint}</span>
          </Link>
        </section>
      )}

      <section className="space-y-1">
        <h2 className="text-lg font-semibold">{t.statsTitle}</h2>
        <p className="text-sm">{t.statsLine(home.learned.learning, home.learned.review, home.learned.known, home.learned.bank)}</p>
        <p className="text-xs text-muted">{t.levelNote}</p>
      </section>

      <section className="space-y-3" data-testid="de-plan">
        <h2 className="text-lg font-semibold">{t.plan.title}</h2>
        <p className="text-sm">{t.plan.total(totalHours(totalMinutes))}</p>
        <p className="text-sm">
          {home.minutes.average.assumed ? t.plan.assumed(home.minutes.average.activeDays) : t.plan.average(home.minutes.average.minutes)}
        </p>
        <EtaTable title={t.plan.scenarioCurrent} etas={levelEtas(totalMinutes, home.minutes.average.minutes, home.date)} />
        {scenarioEtas(totalMinutes, home.date).map((s) => (
          <EtaTable key={s.minutes} title={t.plan.scenarioTitle(s.minutes)} etas={s.etas} />
        ))}
        <p className="text-xs text-muted">{t.plan.warning}</p>
        <p className="text-xs text-muted">{t.plan.source}</p>
      </section>
    </section>
  );
}

function EtaTable({ title, etas }: { title: string; etas: LevelEta[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="text-left font-medium">{title}</caption>
        <thead className="text-left text-muted">
          <tr>
            <th className="py-1 pr-2 font-normal">{t.plan.tableLevel}</th>
            <th className="py-1 pr-2 font-normal">{t.plan.tableHours}</th>
            <th className="py-1 font-normal">{t.plan.tableDate}</th>
          </tr>
        </thead>
        <tbody>
          {etas.map((e) => (
            <tr key={e.level} className="border-t border-border">
              <td className="py-1 pr-2">{e.level}</td>
              <td className="py-1 pr-2 tabular-nums">{t.plan.hours(GOETHE_LEVEL_HOURS[e.level].min, GOETHE_LEVEL_HOURS[e.level].max)}</td>
              <td className="py-1">
                {e.reachedMax
                  ? t.plan.reached
                  : t.plan.range(e.from ? formatIsoDate(e.from, "short") : t.plan.reached, e.to ? formatIsoDate(e.to, "short") : "")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Kullanıcıya özel veri Suspense içinde okunur (Cache Components; Bugün sayfasındaki desen).
export default function GermanHomePage() {
  return (
    <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
      <GermanHomeContent />
    </Suspense>
  );
}
