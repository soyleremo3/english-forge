"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { saveLearnedAction } from "@/app/(app)/videos/actions";
import { DiffView } from "@/components/text/diff-view";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { VideoSummaryFeedback } from "@/lib/prompts/video-summary";
import { LEARNED_LIMITS } from "@/lib/videos/video";
import type { SaveLearnedResult } from "@/lib/videos/videos-server";

const t = tr.videos.learned;

type Shown = { text: string; feedback: VideoSummaryFeedback | null };

/** "Ne öğrendin?" (SPEC 8.2): kaydet → Dinleme görevi; yapay zekâ açıksa geri bildirim ve hata defteri. */
export function LearnedForm({ videoId, previous }: { videoId: string; previous: Shown | null }) {
  const hydrated = useHydrated();
  const area = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Extract<SaveLearnedResult, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(previous);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = area.current?.value ?? "";
    setBusy(true);
    setError(null);
    const res = await saveLearnedAction({ id: videoId, text });
    setBusy(false);
    if (!res.ok) {
      setError(res.error === "too_short" || res.error === "too_long" ? t[res.error] : t.failed);
      return;
    }
    setResult(res);
    setShown({ text: text.trim(), feedback: res.feedback.ok ? res.feedback.feedback : null });
  };

  const fb = shown?.feedback ?? null;
  const aiNote =
    result && !result.feedback.ok
      ? result.feedback.reason === "disabled"
        ? t.disabled
        : aiFailText(result.feedback.reason, t.savedNoFeedback)
      : null;

  return (
    <section aria-labelledby="learned-title" className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h2 id="learned-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <p className="text-sm text-muted">{t.prompt}</p>
      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="learned-text" className="text-sm font-medium">
          {t.label}
        </label>
        <textarea
          ref={area}
          id="learned-text"
          name="text"
          lang="en"
          rows={4}
          maxLength={LEARNED_LIMITS.maxChars}
          className="w-full rounded-xl border border-border bg-background p-3 text-base"
          aria-describedby="learned-hint"
        />
        <p id="learned-hint" className="text-xs text-muted">
          {t.hint(LEARNED_LIMITS.minChars, LEARNED_LIMITS.maxChars, LEARNED_LIMITS.taskMinWords)}
        </p>
        <button
          type="submit"
          disabled={!hydrated || busy}
          className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {busy ? t.saving : t.submit}
        </button>
      </form>

      <div aria-live="polite" className="space-y-2">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {result && (
          <p role="status" className="text-sm text-success" data-testid="learned-status">
            {result.completesTask ? t.taskDone(result.xpGained) : t.tooShortForTask}
          </p>
        )}
        {result?.dayJustCompleted && (
          <Link href="/?celebrate=1" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">
            {t.dayDone}
          </Link>
        )}
        {aiNote && <p className="text-sm text-muted">{aiNote}</p>}
      </div>

      {shown && (
        <div className="space-y-2 border-t border-border pt-3" data-testid="learned-feedback">
          <p className="text-sm text-muted">{t.previous}</p>
          <TappableText as="p" context="video" source="video" className="whitespace-pre-wrap">
            {shown.text}
          </TappableText>
          {fb && (
            <>
              <p className="text-sm">
                <span className="text-muted">{t.comment}: </span>
                {fb.comment_tr}
              </p>
              {fb.corrected && (
                <div>
                  <p className="text-sm text-muted">{t.corrected}</p>
                  <DiffView context="video" source="video" before={shown.text} after={fb.corrected} />
                </div>
              )}
              {fb.errors.length > 0 ? (
                <div>
                  <p className="text-sm text-muted">{t.errors}</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {fb.errors.map((err, i) => (
                      <li key={i}>
                        <TappableText context="video" source="video" className="text-danger line-through">
                          {err.original}
                        </TappableText>{" "}
                        →{" "}
                        <TappableText context="video" source="video" className="text-success">
                          {err.corrected}
                        </TappableText>
                        : {err.rule_tr}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                !fb.inappropriate && <p className="text-sm text-success">{t.noErrors}</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
