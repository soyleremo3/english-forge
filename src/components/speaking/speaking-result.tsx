import Link from "next/link";
import { TappableText } from "@/components/dictionary/tappable-text";
import { UnofficialBadge } from "@/components/ielts/ielts-feedback";
import { ErrorList } from "@/components/text/diff-view";
import { tr } from "@/i18n/tr";
import { formatBand, SPEAKING_CRITERIA } from "@/lib/ielts/band";
import { promptQuestions } from "@/lib/ielts/speaking";
import type { EvalStatus, SpeakingAttemptView } from "@/lib/ielts/speaking-server";
import { speakingPartToSlug } from "@/lib/ielts/tasks";
import { fluencyStats, trend } from "@/lib/speaking/fluency";
import { ROUNDS_432 } from "@/lib/speaking/limits";
import { DeviceAudioList, RequestSpeakingEval } from "./device-audio";

const t = tr.ielts.speaking.result;
const ta = tr.ielts.attempt;

type FailReason = Exclude<EvalStatus, { ok: true }>["reason"];

function sourceText(source: "ai" | "browser" | "none"): string {
  return source === "ai" ? t.sourceAi : source === "browser" ? t.sourceBrowser : t.sourceNone;
}

/** Speaking Part 1/2/3 sonucu (SPEC 9.2): tahmini band, dört kriter, transkriptler, cihazdaki ses, hatalar. */
export function SpeakingResultView({
  attempt,
  aiEnabled,
  noticeAccepted,
  reason,
}: {
  attempt: Extract<SpeakingAttemptView, { kind: "speaking_part1" | "speaking_part2" | "speaking_part3" }>;
  aiEnabled: boolean;
  noticeAccepted: boolean;
  reason?: FailReason;
}) {
  const { result, prompt } = attempt;
  const questions = promptQuestions(prompt);
  const ai = result.ai;
  return (
    <div className="space-y-5">
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-4">
        {prompt.task === "speaking_part1" ? (
          <TappableText as="h2" context="speaking" className="font-semibold">
            {prompt.topic}
          </TappableText>
        ) : (
          <TappableText as="div" context="speaking" className="space-y-1">
            <h2 className="font-semibold">{prompt.card.topic}</h2>
            {prompt.task === "speaking_part2" && (
              <ul className="list-disc pl-5 text-sm text-muted">
                {prompt.card.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </TappableText>
        )}
        <p className="text-xs text-muted tabular-nums">{t.totalSpeaking(attempt.durationSeconds)}</p>
        <DeviceAudioList attemptId={attempt.id} labels={questions} />
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">{ta.feedbackTitle}</h2>
        {ai ? (
          ai.inappropriate ? (
            <p className="rounded-xl bg-warning/10 p-3 text-sm" role="note">
              {ai.comment_tr || ta.inappropriate}
            </p>
          ) : (
            <div className="space-y-5" data-testid="speaking-feedback">
              <section className="space-y-1 rounded-xl border border-border p-3" data-testid="ielts-band">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{ta.band}</h3>
                  <UnofficialBadge />
                </div>
                <p className="text-3xl font-semibold tabular-nums">{formatBand(ai.band)}</p>
                <p className="text-xs text-muted">{ta.bandRule}</p>
              </section>
              <ul className="grid gap-3 sm:grid-cols-2">
                {SPEAKING_CRITERIA.map((k) => (
                  <li key={k} className="space-y-1 rounded-xl border border-border p-3" data-testid={`criterion-${k}`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold">{t.criteria[k]}</h3>
                      <span className="font-semibold tabular-nums">{formatBand(ai.criteria[k].band)}</span>
                    </div>
                    <p className="text-sm">{ai.criteria[k].reason_tr}</p>
                    <p className="text-sm">
                      <span className="font-medium text-accent">{ta.tip}: </span>
                      {ai.criteria[k].tip_tr}
                    </p>
                  </li>
                ))}
              </ul>
              {ai.comment_tr && (
                <section className="space-y-1">
                  <h3 className="text-sm font-semibold text-muted">{ta.comment}</h3>
                  <p>{ai.comment_tr}</p>
                </section>
              )}
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-muted">{ta.errors}</h3>
                {ai.errors.length > 0 ? (
                  <>
                    <ErrorList context="speaking" errors={ai.errors} />
                    <p className="text-xs text-muted">{ta.savedToLog}</p>
                  </>
                ) : (
                  <p className="text-success">{ta.noErrors}</p>
                )}
              </section>
            </div>
          )
        ) : aiEnabled ? (
          <RequestSpeakingEval attemptId={attempt.id} noticeAccepted={noticeAccepted} initialReason={reason} />
        ) : (
          <p className="text-sm text-muted">{ta.aiOff}</p>
        )}
      </section>

      <section className="space-y-2" data-testid="speaking-transcripts">
        <h2 className="text-sm font-semibold text-muted">{t.transcripts}</h2>
        <p className="text-xs text-muted">{sourceText(result.transcript_source)}</p>
        <ol className="space-y-2">
          {result.clips.map((c, i) => (
            <li key={questions[i] ?? i} className="space-y-1 rounded-xl border border-border bg-surface p-3">
              <TappableText as="p" context="speaking" className="text-sm font-medium">
                {questions[i]}
              </TappableText>
              <TappableText as="p" context="speaking" className="whitespace-pre-wrap">
                {c.transcript?.trim() ? c.transcript : <span className="text-muted">{t.noTranscript}</span>}
              </TappableText>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        {prompt.task === "speaking_part2" && (
          <Link
            href={`/ielts/speaking/part3?from=${attempt.id}`}
            className="block min-h-12 flex-1 content-center rounded-xl bg-accent px-4 text-center font-semibold text-white hover:opacity-90"
          >
            {t.toPart3}
          </Link>
        )}
        <Link
          href={`/ielts/speaking/${speakingPartToSlug(attempt.kind)}`}
          className="block min-h-12 flex-1 content-center rounded-xl border border-border bg-surface px-4 text-center font-medium hover:bg-surface-hover"
        >
          {t.again}
        </Link>
      </div>
    </div>
  );
}

/** 4/3/2 sonucu (SPEC 9.3): üç tur yan yana (süre, kelime, kelime/dk, tekrar oranı), yorum ve transkriptler. */
export function Result432View({
  attempt,
  aiEnabled,
  noticeAccepted,
  reason,
}: {
  attempt: Extract<SpeakingAttemptView, { kind: "speaking_432" }>;
  aiEnabled: boolean;
  noticeAccepted: boolean;
  reason?: FailReason;
}) {
  const t4 = tr.ielts.s432;
  const { result } = attempt;
  const stats = result.rounds.map((r) => fluencyStats(r));
  const hasTranscript = stats.some((s) => s.words !== null && s.words > 0);
  const pct = (n: number | null) => (n === null ? t4.table.none : `%${Math.round(n * 100)}`);
  const arrow = (prev: number | null, next: number | null) => {
    const d = trend(prev, next);
    return d ? ` (${t4.trend[d]})` : "";
  };
  const labels = ROUNDS_432.map((s, i) => t4.round(i + 1, s / 60));
  return (
    <div className="space-y-5">
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-4">
        <TappableText as="h2" context="speaking" className="font-semibold">
          {attempt.prompt.topic}
        </TappableText>
        <DeviceAudioList attemptId={attempt.id} labels={labels} />
      </section>

      <section className="space-y-2 rounded-2xl border border-border bg-surface p-4" data-testid="table-432">
        <h2 className="text-lg font-semibold">{t4.table.title}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-1 font-semibold">{t4.table.round}</th>
                <th className="py-1 text-right font-semibold">{t4.table.time}</th>
                <th className="py-1 text-right font-semibold">{t4.table.wpm}</th>
                <th className="py-1 text-right font-semibold">{t4.table.repetition}</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s, i) => (
                <tr key={labels[i]} className="border-b border-border last:border-0">
                  <td className="py-1">{i + 1}</td>
                  <td className="py-1 text-right">{tr.ielts.speaking.seconds(s.seconds)}</td>
                  <td className="py-1 text-right">
                    {s.wpm === null ? t4.table.none : s.wpm.toLocaleString("tr-TR")}
                    {i > 0 && arrow(stats[i - 1]!.wpm, s.wpm)}
                  </td>
                  <td className="py-1 text-right">
                    {pct(s.repetition)}
                    {i > 0 && arrow(stats[i - 1]!.repetition, s.repetition)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">{hasTranscript ? t4.wpmHint : t4.noTranscript}</p>
      </section>

      {result.comment_tr && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold text-muted">{t4.comment}</h2>
          <p>{result.comment_tr}</p>
        </section>
      )}

      {!attempt.sentToAi && aiEnabled && (
        <RequestSpeakingEval attemptId={attempt.id} noticeAccepted={noticeAccepted} initialReason={reason} />
      )}

      <section className="space-y-2" data-testid="speaking-transcripts">
        <h2 className="text-sm font-semibold text-muted">{t.transcripts}</h2>
        <p className="text-xs text-muted">{sourceText(result.transcript_source)}</p>
        <ol className="space-y-2">
          {result.rounds.map((r, i) => (
            <li key={labels[i]} className="space-y-1 rounded-xl border border-border bg-surface p-3">
              <p className="text-sm font-medium">{labels[i]}</p>
              <TappableText as="p" context="speaking" className="whitespace-pre-wrap">
                {r.transcript?.trim() ? r.transcript : <span className="text-muted">{t.noTranscript}</span>}
              </TappableText>
            </li>
          ))}
        </ol>
      </section>

      <Link
        href="/ielts/speaking/432"
        className="block min-h-12 content-center rounded-xl border border-border bg-surface px-4 text-center font-medium hover:bg-surface-hover"
      >
        {t.again}
      </Link>
    </div>
  );
}
