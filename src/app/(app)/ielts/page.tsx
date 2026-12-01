import Link from "next/link";
import { Suspense } from "react";
import { BandChart, type BandPoint } from "@/components/ielts/band-chart";
import { UnofficialBadge } from "@/components/ielts/ielts-feedback";
import { IeltsGoal } from "@/components/ielts/ielts-goal";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { daysUntil } from "@/lib/gamification";
import { formatBand } from "@/lib/ielts/band";
import { listIeltsAttempts } from "@/lib/ielts/ielts-server";
import { overtimeMinutes } from "@/lib/ielts/tasks";
import { loadSettings } from "@/lib/study-days";
import { formatIsoDate, getStudyDate } from "@/lib/time";

const t = tr.ielts;

// IELTS ana ekranı (SPEC 9.1): sınav tarihi ve hedef band, görev başlatma, tahmini band grafiği, deneme geçmişi.
export default function IeltsPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <IeltsHome />
      </Suspense>
    </section>
  );
}

async function IeltsHome() {
  const { supabase, userId, now } = await requireUser();
  const [settings, attempts] = await Promise.all([loadSettings(supabase, userId), listIeltsAttempts(supabase, userId)]);
  const today = getStudyDate(now);
  const date = settings.ielts_target_date;
  const points: BandPoint[] = attempts
    .filter((a) => a.band !== null)
    .map((a) => ({ id: a.id, date: a.studyDate, kind: a.kind, band: a.band ?? 0 }))
    .reverse();

  return (
    <>
      <IeltsGoal
        date={date}
        band={settings.ielts_target_band}
        daysLeft={date ? daysUntil(today, date) : null}
        dateLabel={date ? formatIsoDate(date) : null}
      />

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.start.title}</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <li>
            <Link
              href="/ielts/write/task1"
              className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
            >
              <span className="block font-medium">{t.start.task1}</span>
              <span className="block text-sm text-muted">{t.start.task1Hint}</span>
            </Link>
          </li>
          <li>
            <Link
              href="/ielts/write/task2"
              className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
            >
              <span className="block font-medium">{t.start.task2}</span>
              <span className="block text-sm text-muted">{t.start.task2Hint}</span>
            </Link>
          </li>
        </ul>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{t.chart.title}</h2>
          <UnofficialBadge />
        </div>
        <BandChart points={points} target={settings.ielts_target_band} />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.history.title}</h2>
        {attempts.length === 0 ? (
          <p className="text-muted">{t.history.empty}</p>
        ) : (
          <ul className="space-y-2" data-testid="ielts-history">
            {attempts.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/ielts/${a.id}`}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface p-3 hover:bg-surface-hover"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {t.kinds[a.kind]} · <span className="text-muted">{formatIsoDate(a.studyDate)}</span>
                    </span>
                    <span lang="en" className="block truncate text-sm text-muted">
                      {a.promptText}
                    </span>
                    <span className="block text-xs text-muted tabular-nums">
                      {t.history.words(a.wordCount)} · {t.history.duration(Math.max(1, Math.round(a.durationSeconds / 60)))}
                      {a.overtimeSeconds > 0 && (
                        <span className="text-warning"> · {t.history.over(overtimeMinutes(a.overtimeSeconds))}</span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {a.band !== null ? (
                      <>
                        <span className="block text-lg font-semibold tabular-nums">{formatBand(a.band)}</span>
                        <span className="block text-[11px] text-muted">{t.unofficial}</span>
                      </>
                    ) : (
                      <span className="block text-xs text-muted">{t.history.noFeedback}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
