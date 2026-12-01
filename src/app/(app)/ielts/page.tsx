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
import { isSpeakingPart, overtimeMinutes } from "@/lib/ielts/tasks";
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
    .flatMap((a) => {
      if (a.band === null) return [];
      const kind = a.kind;
      if (kind === "writing_task1" || kind === "writing_task2" || isSpeakingPart(kind))
        return [{ id: a.id, date: a.studyDate, kind, band: a.band }];
      return [];
    })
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
        <StartGroup
          title={t.start.writing}
          items={[
            { href: "/ielts/write/task1", title: t.start.task1, hint: t.start.task1Hint },
            { href: "/ielts/write/task2", title: t.start.task2, hint: t.start.task2Hint },
          ]}
        />
        <StartGroup
          title={t.start.speaking}
          items={[
            { href: "/ielts/speaking/part1", title: t.speaking.parts.speaking_part1.title, hint: t.speaking.parts.speaking_part1.hint },
            { href: "/ielts/speaking/part2", title: t.speaking.parts.speaking_part2.title, hint: t.speaking.parts.speaking_part2.hint },
            { href: "/ielts/speaking/part3", title: t.speaking.parts.speaking_part3.title, hint: t.speaking.parts.speaking_part3.hint },
            { href: "/ielts/speaking/432", title: t.speaking.parts.speaking_432.title, hint: t.speaking.parts.speaking_432.hint },
          ]}
        />
        <StartGroup
          title={t.start.practice}
          items={[
            { href: "/ielts/reading", title: t.start.reading, hint: t.start.readingHint },
            { href: "/ielts/listening", title: t.start.listening, hint: t.start.listeningHint },
          ]}
        />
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
                      {a.kind.startsWith("speaking") ? (
                        t.history.seconds(a.durationSeconds)
                      ) : a.kind === "reading" || a.kind === "listening" ? (
                        t.history.duration(Math.max(1, Math.round(a.durationSeconds / 60)))
                      ) : (
                        <>
                          {t.history.words(a.wordCount)} ·{" "}
                          {t.history.duration(Math.max(1, Math.round(a.durationSeconds / 60)))}
                          {a.overtimeSeconds > 0 && (
                            <span className="text-warning"> · {t.history.over(overtimeMinutes(a.overtimeSeconds))}</span>
                          )}
                        </>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {a.score ? (
                      <span className="block text-lg font-semibold tabular-nums">
                        {t.history.score(a.score.correct, a.score.total)}
                      </span>
                    ) : a.kind === "reading" || a.kind === "listening" ? (
                      <span className="block text-xs text-muted">{t.history.noScore}</span>
                    ) : a.kind === "speaking_432" ? null : a.band !== null ? (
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

function StartGroup({ title, items }: { title: string; items: { href: string; title: string; hint: string }[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-muted">{title}</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover">
              <span className="block font-medium">{i.title}</span>
              <span className="block text-sm text-muted">{i.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
