"use client";

import { useRef, useState } from "react";
import { checkSummaryAction } from "@/app/(app)/read/[id]/actions";
import { DiffView, ErrorList } from "@/components/text/diff-view";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { SUMMARY_TEXT_MAX, SUMMARY_TEXT_MIN, type ReadingSummaryFeedback } from "@/lib/prompts/reading-summary";

const t = tr.reader.summary;

/** Bölüm sonu "2–3 cümleyle özetle" (SPEC 8.1). Özet saklanmaz; yalnızca geri bildirim gösterilir. */
export function SummaryPanel({ chapter, onClose }: { chapter: string; onClose: () => void }) {
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ summary: string; feedback: ReadingSummaryFeedback } | null>(null);
  const empty = chapter.trim().length === 0;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = formRef.current;
    if (!form || pending) return;
    const summary = String(new FormData(form).get("summary") ?? "").trim();
    setError(null);
    if (summary.length < SUMMARY_TEXT_MIN || summary.length > SUMMARY_TEXT_MAX) {
      setError(t.invalid);
      return;
    }
    setPending(true);
    const res = await checkSummaryAction({ chapter, summary });
    setPending(false);
    if (res.ok) setResult({ summary, feedback: res.feedback });
    else if (res.reason === "invalid") setError(t.invalid);
    else if (res.reason === "disabled") setError(t.disabled);
    else if (res.reason === "budget") setError(tr.ai.budgetFull);
    else setError(t.tryTomorrow);
  };

  return (
    <section
      aria-labelledby="summary-title"
      className="space-y-3 rounded-2xl border border-border bg-surface p-4"
      data-testid="summary-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="summary-title" className="text-lg font-semibold">
          {t.title}
        </h2>
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-border px-3 text-sm hover:bg-surface-hover">
          {t.close}
        </button>
      </div>
      {empty ? (
        <p className="text-muted">{t.noText}</p>
      ) : result ? (
        <div className="space-y-2" data-testid="summary-feedback">
          <p className={result.feedback.understood ? "text-success" : "text-warning"}>
            {result.feedback.understood ? t.understood : t.notUnderstood}
          </p>
          <p>{result.feedback.comment_tr}</p>
          {result.feedback.corrected && (
            <>
              <h3 className="text-sm font-medium">{t.corrected}</h3>
              <DiffView context="reader" before={result.summary} after={result.feedback.corrected} />
            </>
          )}
          {result.feedback.errors.length > 0 && (
            <>
              <h3 className="text-sm font-medium">{t.errors}</h3>
              <ErrorList context="reader" errors={result.feedback.errors} />
            </>
          )}
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} className="space-y-2">
          <p className="text-sm">{t.prompt}</p>
          <label htmlFor="summary-text" className="block text-sm font-medium">
            {t.label}
          </label>
          <textarea
            id="summary-text"
            name="summary"
            lang="en"
            rows={4}
            maxLength={SUMMARY_TEXT_MAX}
            className="w-full rounded-xl border border-border bg-background p-3 text-base"
            aria-describedby="summary-hint"
          />
          <p id="summary-hint" className="text-xs text-muted">
            {t.hint(SUMMARY_TEXT_MIN, SUMMARY_TEXT_MAX)}
          </p>
          <button
            type="submit"
            disabled={!hydrated || pending}
            className="min-h-11 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {pending ? t.checking : t.submit}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
