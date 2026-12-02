"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { saveJournalAction, suggestTopicAction } from "@/app/(app)/journal/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { countWords, JOURNAL_DRAFT_KEY, JOURNAL_LIMITS } from "@/lib/journal";

const t = tr.journal;

type Draft = { date: string; title: string; body: string };

function readDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(JOURNAL_DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Draft>;
    if (typeof d.body !== "string") return null;
    return { date: typeof d.date === "string" ? d.date : "", title: typeof d.title === "string" ? d.title : "", body: d.body };
  } catch {
    return null;
  }
}

function writeDraft(d: Draft) {
  try {
    if (d.body.trim() === "" && d.title.trim() === "") localStorage.removeItem(JOURNAL_DRAFT_KEY);
    else localStorage.setItem(JOURNAL_DRAFT_KEY, JSON.stringify(d));
  } catch {
    // Depolama kapalı (gizli sekme): taslak yalnızca sayfa açıkken durur.
  }
}

const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";

/**
 * Günlük yazı editörü (SPEC 7.3). Alanlar kontrolsüz: telefonda sayfa tam yüklenmeden yazılan metin kaybolmaz.
 * Taslak her değişiklikte (kısa gecikmeyle) bu cihazda saklanır; sayfa yenilense de geri gelir, kayıtta silinir.
 */
export function JournalEditor({ today, aiEnabled, journalAi }: { today: string; aiEnabled: boolean; journalAi: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const [words, setWords] = useState(0);
  const [restored, setRestored] = useState(false);
  const [sendToAi, setSendToAi] = useState(aiEnabled && journalAi);
  const [topic, setTopic] = useState<{ text: string; source: "ai" | "list" } | null>(null);
  const [recentTopics, setRecentTopics] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggest] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const field = (name: "date" | "title" | "body") => {
    const el = formRef.current?.elements.namedItem(name);
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null;
  };

  const snapshot = (): Draft => ({
    date: field("date")?.value ?? today,
    title: field("title")?.value ?? "",
    body: field("body")?.value ?? "",
  });

  // Açılışta taslağı geri yükle (sunucu çiziminden önce yazılan metin varsa ona dokunma).
  // localStorage dış sistem: okuma bir sonraki karede yapılır, sonuç state'e oradan yazılır.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const draft = readDraft();
      const body = field("body");
      const title = field("title");
      const date = field("date");
      if (draft && body && body.value.trim() === "") {
        body.value = draft.body;
        if (title && title.value === "") title.value = draft.title;
        if (date && draft.date && draft.date <= today) date.value = draft.date;
        setRestored(draft.body.trim() !== "");
      }
      setWords(countWords(body?.value ?? ""));
    });
    const pending = timer;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(pending.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca ilk açılışta
  }, []);

  const onInput = () => {
    setWords(countWords(field("body")?.value ?? ""));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => writeDraft(snapshot()), 400);
  };

  // Sekme gizlenirken / sayfa kapanırken taslağı hemen yaz (telefonda uygulama arka plana atılınca).
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") writeDraft(snapshot());
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- snapshot yalnızca DOM okur
  }, []);

  const clearDraft = () => {
    writeDraft({ date: today, title: "", body: "" });
    formRef.current?.reset();
    setWords(0);
    setRestored(false);
  };

  const suggest = () => {
    startSuggest(async () => {
      const res = await suggestTopicAction(recentTopics);
      if (!res) return;
      setTopic({ text: res.topic, source: res.source });
      setRecentTopics((r) => [res.topic, ...r].slice(0, 10));
    });
  };

  const useTopicAsTitle = () => {
    const title = field("title");
    if (title && topic) {
      title.value = topic.text.slice(0, JOURNAL_LIMITS.title);
      onInput();
    }
  };

  const submit = () => {
    const form = formRef.current;
    if (!form) return;
    clearTimeout(timer.current);
    writeDraft(snapshot());
    setError(null);
    const data = new FormData(form);
    startTransition(async () => {
      const res = await saveJournalAction(data);
      if (!res.ok) {
        setError(res.error === "invalid" ? t.invalid : t.saveError);
        return;
      }
      writeDraft({ date: today, title: "", body: "" });
      const params = new URLSearchParams({ xp: String(res.xpGained) });
      if (res.feedback && !res.feedback.ok) params.set("ai", res.feedback.reason);
      if (res.dayJustCompleted) params.set("dayDone", "1");
      router.push(`/journal/${res.id}?${params.toString()}`);
    });
  };

  return (
    <form
      ref={formRef}
      onInput={onInput}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-4 rounded-2xl border border-border bg-surface p-4"
    >
      <h2 className="text-lg font-semibold">{t.newTitle}</h2>

      <div className="flex flex-wrap items-start gap-2">
        <button
          type="button"
          onClick={suggest}
          disabled={suggesting || !hydrated}
          className="min-h-11 rounded-xl border border-accent/40 bg-accent-soft px-4 text-sm font-medium text-accent disabled:opacity-60"
        >
          {suggesting ? t.suggesting : t.suggest}
        </button>
        {topic && (
          <div className="min-w-0 flex-1 rounded-xl bg-surface-hover px-3 py-2 text-sm" data-testid="journal-topic">
            <p className="text-xs text-muted">
              {t.topicLabel} · {topic.source === "ai" ? t.topicFromAi : t.topicFromList}
            </p>
            <TappableText as="p" context="journal" className="font-medium">
              {topic.text}
            </TappableText>
            <button type="button" onClick={useTopicAsTitle} className="mt-1 text-xs font-medium text-accent underline">
              {t.useTopic}
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div className="space-y-1">
          <label htmlFor="journal-date" className="block text-sm font-medium">
            {t.date}
          </label>
          <input id="journal-date" name="date" type="date" required defaultValue={today} max={today} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="journal-title" className="block text-sm font-medium">
            {t.titleLabel}
          </label>
          <input id="journal-title" name="title" maxLength={JOURNAL_LIMITS.title} lang="en" className={inputClass} />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="journal-body" className="block text-sm font-medium">
          {t.bodyLabel}
        </label>
        <textarea
          id="journal-body"
          name="body"
          required
          rows={10}
          maxLength={JOURNAL_LIMITS.body}
          lang="en"
          autoCapitalize="sentences"
          placeholder={t.bodyPlaceholder}
          className="w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed"
        />
        <p className="flex flex-wrap justify-between gap-2 text-sm text-muted" aria-live="polite">
          <span className="font-medium tabular-nums text-foreground" data-testid="journal-word-count">
            {t.words(words)}
          </span>
          <span>{t.taskHint(words, JOURNAL_LIMITS.taskMinWords)}</span>
        </p>
        <p className="text-xs text-muted">
          {restored ? t.draftRestored : t.draftSaved}{" "}
          <button type="button" onClick={clearDraft} className="underline">
            {t.clearDraft}
          </button>
        </p>
      </div>

      {aiEnabled ? (
        <div className="space-y-2 rounded-xl bg-surface-hover p-3">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              name="send_to_ai"
              checked={sendToAi}
              onChange={(e) => setSendToAi(e.target.checked)}
              className="size-5 accent-[var(--accent)]"
            />
            {t.sendToAi}
          </label>
          <p className="text-xs text-muted" role="note">
            {t.privacy}
          </p>
          <p className="text-xs text-muted">{t.bandHint(JOURNAL_LIMITS.bandMinWords)}</p>
        </div>
      ) : (
        <p className="text-sm text-muted">{t.aiOff}</p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || !hydrated}
        className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {pending ? (sendToAi && aiEnabled ? t.sending : t.saving) : sendToAi && aiEnabled ? t.saveAndSend : t.save}
      </button>
    </form>
  );
}
