import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { IeltsFeedbackView } from "@/components/ielts/ielts-feedback";
import { RequestIeltsFeedback } from "@/components/ielts/request-ielts-feedback";
import { Task1Chart } from "@/components/ielts/task1-chart";
import { tr } from "@/i18n/tr";
import type { AiFailReason } from "@/lib/ai-task";
import { requireUser } from "@/lib/auth/current-user";
import { PracticeResultView } from "@/components/ielts/practice-result";
import { Result432View, SpeakingResultView } from "@/components/speaking/speaking-result";
import { getIeltsAttempt, ieltsAttemptKind } from "@/lib/ielts/ielts-server";
import { getPracticeAttempt } from "@/lib/ielts/practice-server";
import { getSpeakingAttempt } from "@/lib/ielts/speaking-server";
import { kindToSlug, overtimeMinutes, WRITING_TASKS } from "@/lib/ielts/tasks";
import { loadSettings } from "@/lib/study-days";
import { formatIsoDate } from "@/lib/time";

const t = tr.ielts.attempt;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ xp?: string; ai?: string; dayDone?: string }>;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS: readonly AiFailReason[] = [
  "disabled",
  "budget",
  "quota",
  "busy",
  "timeout",
  "network",
  "billing",
  "config",
  "invalid_request",
  "bad_output",
  "unavailable",
];
const SPEAKING_REASONS = [...REASONS, "notice", "audio"] as const;

// Tek IELTS denemesi ve sonucu (SPEC 9.1–9.4): türe göre Writing, Speaking, 4/3/2 ya da Reading/Listening görünümü.
export default function IeltsAttemptPage(props: Props) {
  return (
    <section className="space-y-4">
      <Link href="/ielts" className="text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <AttemptLoader {...props} />
      </Suspense>
    </section>
  );
}

async function AttemptLoader({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const kind = await ieltsAttemptKind(supabase, userId, id);
  if (!kind) notFound();
  if (kind === "reading" || kind === "listening") {
    const practice = await getPracticeAttempt(supabase, userId, id);
    if (!practice) notFound();
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-semibold">{tr.ielts.kinds[kind]}</h1>
        <PracticeResultView attempt={practice} />
      </div>
    );
  }
  if (kind !== "writing_task1" && kind !== "writing_task2") {
    const [speaking, settings] = await Promise.all([getSpeakingAttempt(supabase, userId, id), loadSettings(supabase, userId)]);
    if (!speaking) notFound();
    const xpSpeaking = Number(query.xp);
    const sReason = SPEAKING_REASONS.find((r) => r === query.ai);
    const evalReason = sReason === "disabled" ? undefined : sReason;
    const common = {
      aiEnabled: settings.ai_enabled,
      noticeAccepted: settings.speaking_ai_notice_at !== null,
      reason: evalReason,
    };
    return (
      <div className="space-y-5">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">{tr.ielts.kinds[speaking.kind]}</h1>
          <p className="text-sm text-muted tabular-nums">{formatIsoDate(speaking.studyDate)}</p>
        </header>
        {query.xp !== undefined && Number.isFinite(xpSpeaking) && (
          <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
            {tr.ielts.speaking.result.savedXp(xpSpeaking)}
            {query.dayDone === "1" && (
              <>
                {" "}
                <Link href="/?celebrate=1" className="font-medium underline">
                  {tr.celebration.title}
                </Link>
              </>
            )}
          </p>
        )}
        {speaking.kind === "speaking_432" ? (
          <Result432View attempt={speaking} {...common} />
        ) : (
          <SpeakingResultView attempt={speaking} {...common} />
        )}
      </div>
    );
  }
  const [attempt, settings] = await Promise.all([getIeltsAttempt(supabase, userId, id), loadSettings(supabase, userId)]);
  if (!attempt) notFound();

  const xp = Number(query.xp);
  const reason = REASONS.find((r) => r === query.ai);
  const minutes = Math.max(1, Math.round(attempt.durationSeconds / 60));

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{tr.ielts.kinds[attempt.kind]}</h1>
        <p className="text-sm text-muted tabular-nums">
          {formatIsoDate(attempt.studyDate)} · {t.meta(attempt.wordCount, WRITING_TASKS[attempt.kind].minWords, minutes)}
          {attempt.overtimeSeconds > 0 && (
            <span className="text-warning"> · {t.over(overtimeMinutes(attempt.overtimeSeconds))}</span>
          )}
        </p>
      </header>

      {query.xp !== undefined && Number.isFinite(xp) && (
        <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
          {t.savedXp(xp)}
          {query.dayDone === "1" && (
            <>
              {" "}
              <Link href="/?celebrate=1" className="font-medium underline">
                {tr.celebration.title}
              </Link>
            </>
          )}
        </p>
      )}

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-muted">{t.question}</h2>
        <TappableText as="p" context="ielts" className="font-medium leading-relaxed">
          {attempt.prompt.text}
        </TappableText>
        {attempt.prompt.task === "writing_task1" && <Task1Chart data={attempt.prompt.chart} />}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted">{t.answer}</h2>
        <TappableText as="article" context="ielts" className="whitespace-pre-wrap rounded-2xl border border-border bg-surface p-4 leading-relaxed">
          {attempt.response}
        </TappableText>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">{t.feedbackTitle}</h2>
        {attempt.feedback ? (
          <IeltsFeedbackView kind={attempt.kind} feedback={attempt.feedback} />
        ) : settings.ai_enabled ? (
          <>
            <p className="text-sm text-muted">{t.requestHint}</p>
            <RequestIeltsFeedback id={attempt.id} initialReason={reason === "disabled" ? undefined : reason} />
          </>
        ) : (
          <p className="text-sm text-muted">{t.aiOff}</p>
        )}
      </section>

      <Link
        href={`/ielts/write/${kindToSlug(attempt.kind)}`}
        className="block min-h-12 content-center rounded-xl border border-border bg-surface px-4 text-center font-medium hover:bg-surface-hover"
      >
        {t.again}
      </Link>
    </div>
  );
}
