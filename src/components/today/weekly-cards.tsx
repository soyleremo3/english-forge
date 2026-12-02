import Link from "next/link";
import { TappableText } from "@/components/dictionary/tappable-text";
import { weeklySuggestionAction } from "@/app/(app)/weekly-actions";
import { tr } from "@/i18n/tr";
import type { DailyNewDecision, DecisionReason } from "@/lib/gamification";
import type { WeekReport } from "@/lib/gamification-server";
import { formatIsoDate } from "@/lib/time";
import { Dismissible } from "./dismissible";

const T = tr.weekly;

function reasonText(r: DecisionReason): string {
  return T.reasons[r.kind](r.value);
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Pazar günü Bugün ekranında haftalık rapor (SPEC 6). */
export function WeeklyReportCard({ report, preview }: { report: WeekReport; preview: DailyNewDecision }) {
  const pct = (v: number | null) => (v === null ? T.none : T.percent(v));
  return (
    <Dismissible storageKey={`ef-weekly-report:${report.to}`} label={T.dismiss}>
      <section
        aria-labelledby="weekly-report-title"
        data-testid="weekly-report"
        className="space-y-4 rounded-2xl border border-accent/30 bg-surface p-5"
      >
        <header className="pr-10">
          <h2 id="weekly-report-title" className="text-lg font-semibold">
            {T.reportTitle}
          </h2>
          <p className="text-sm text-muted">
            {T.reportRange(formatIsoDate(report.from, "short"), formatIsoDate(report.to, "short"))}
          </p>
        </header>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Metric label={T.learned} value={String(report.learnedWords)} />
          <Metric label={T.recall} value={pct(report.reviewAccuracy)} />
          <Metric label={T.time} value={T.minutes(report.minutes)} />
          <Metric label={T.days} value={T.daysValue(report.completedDays)} />
          <Metric label={T.testAvg} value={pct(report.dailyTestAvg)} />
        </dl>

        <div>
          <h3 className="text-sm font-semibold">{T.hardest}</h3>
          {report.hardest.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{T.hardestEmpty}</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {report.hardest.map((w) => (
                <li key={w.userWordId} className="flex items-baseline justify-between gap-3">
                  <span>
                    <TappableText context="weekly" className="font-medium">
                      {w.lemma}
                    </TappableText>
                    <span className="text-muted"> — {w.meaning}</span>
                  </span>
                  <span className="text-xs text-danger tabular-nums">{T.mistakes(w.mistakes)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="rounded-xl bg-accent-soft px-4 py-3 text-sm">
          <p className="font-semibold">{T.previewTitle}</p>
          <p>
            {preview.next !== preview.current
              ? T.previewChange(preview.current, preview.next)
              : T.previewKeep(preview.current)}
          </p>
          {preview.reasons.length > 0 && (
            <p className="mt-1 text-muted">{preview.reasons.map(reasonText).join(" · ")}</p>
          )}
        </div>

        <p className="text-sm">
          <span className="font-semibold">{T.backupTitle}: </span>
          {T.backupBody}{" "}
          <Link href="/me/settings" className="font-medium text-accent underline underline-offset-2">
            {T.backupLink}
          </Link>
        </p>
      </section>
    </Dismissible>
  );
}

/** Pazartesi (ya da o haftanın ilk açılışında) uyarlamalı günlük kelime sayısı önerisi (SPEC 5.9). */
export function SuggestionCard({ decision }: { decision: DailyNewDecision }) {
  const button = "min-h-11 rounded-xl px-5 py-2.5 text-sm font-semibold";
  return (
    <section
      aria-labelledby="suggestion-title"
      data-testid="weekly-suggestion"
      className="space-y-3 rounded-2xl border border-accent/30 bg-accent-soft p-5"
    >
      <h2 id="suggestion-title" className="text-lg font-semibold">
        {T.suggestionTitle}
      </h2>
      <p>{T.suggestionBody(decision.current, decision.next)}</p>
      <div className="text-sm">
        <p className="font-medium">{T.suggestionWhy}</p>
        <ul className="mt-1 list-disc pl-5 text-muted">
          {decision.reasons.map((r) => (
            <li key={r.kind}>{reasonText(r)}</li>
          ))}
        </ul>
      </div>
      <form action={weeklySuggestionAction} className="flex flex-wrap gap-2">
        <button type="submit" name="choice" value="apply" className={`${button} bg-accent text-white hover:opacity-90`}>
          {T.apply}
        </button>
        <button
          type="submit"
          name="choice"
          value="keep"
          className={`${button} border border-border bg-surface font-medium hover:bg-surface-hover`}
        >
          {T.keep}
        </button>
      </form>
    </section>
  );
}
