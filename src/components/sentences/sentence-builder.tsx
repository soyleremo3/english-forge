"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { checkSentencesAction, saveSentenceAction } from "@/app/(app)/sentences/actions";
import { SentenceFeedback } from "@/components/sentences/sentence-feedback";
import { useKeepInView } from "@/hooks/use-keep-in-view";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import { SENTENCE_MAX_LENGTH } from "@/lib/sentences";
import type { SavedSentence, SentencesState, SentenceWord } from "@/lib/sentences-server";

export function SentenceBuilder({ aiEnabled, min, count: initialCount, words, sentences: initial, fromRecent }: SentencesState) {
  const [selected, setSelected] = useState<number[]>(() => words.slice(0, min).map((w) => w.wordId));
  const [sentences, setSentences] = useState<SavedSentence[]>(initial);
  const [count, setCount] = useState(initialCount);
  const [lastXp, setLastXp] = useState<number | null>(null);
  const [checking, startChecking] = useTransition();
  const [checkMessage, setCheckMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const done = count >= min;
  const unchecked = sentences.filter((s) => s.feedback === null).length;

  /** Günün kontrol edilmemiş cümleleri TEK istekte yapay zekâya (SPEC 5.7, 7.2). */
  const check = () => {
    setCheckMessage(null);
    startChecking(async () => {
      const res = await checkSentencesAction().catch(() => ({ ok: false, reason: "unavailable" }) as const);
      if (!res.ok) {
        setCheckMessage({ ok: false, text: aiFailText(res.reason, tr.ai.sentencesSaved) });
        return;
      }
      setSentences(res.sentences);
      setCheckMessage({ ok: true, text: res.xpGained > 0 ? tr.sentences.checkedXp(res.xpGained) : tr.sentences.checkedNoXp });
    });
  };

  if (words.length === 0) {
    return <p className="rounded-xl bg-surface-hover p-4">{tr.sentences.noWords}</p>;
  }

  const toggle = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const onSaved = (s: SavedSentence, newCount: number, xp: number) => {
    setSentences((prev) => [...prev, s]);
    setCount(newCount);
    setLastXp(xp);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface p-4">
        <p className="font-medium tabular-nums" aria-live="polite">
          {tr.sentences.counter(count, min)}
          {lastXp !== null && <span className="ml-2 text-sm text-success">+{lastXp} XP</span>}
        </p>
        {done ? (
          <span className="rounded-full bg-success/15 px-3 py-1 text-sm font-medium text-success">
            ✓ {tr.sentences.taskDone}
          </span>
        ) : (
          <span className="text-sm text-muted">{tr.sentences.needMore(min - count)}</span>
        )}
      </div>
      {done && <p className="text-sm text-muted">{tr.sentences.extraXp}</p>}
      <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm">{aiEnabled ? tr.sentences.aiHint : tr.sentences.aiOff}</p>

      <section aria-labelledby="sentence-words-title" className="space-y-2">
        <h2 id="sentence-words-title" className="font-semibold">
          {fromRecent ? tr.sentences.pickRecent : tr.sentences.pick}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {words.map((w) => {
            const on = selected.includes(w.wordId);
            return (
              <li key={w.wordId}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(w.wordId)}
                  className={`min-h-11 rounded-full px-4 py-2 text-sm font-medium ${
                    on ? "bg-accent text-white" : "border border-border bg-surface hover:bg-surface-hover"
                  }`}
                >
                  <span lang="en">{w.lemma}</span>
                  {w.struggled && (
                    <span className={`ml-2 text-xs ${on ? "text-white/80" : "text-danger"}`}>{tr.sentences.struggled}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="space-y-4">
        {words
          .filter((w) => selected.includes(w.wordId))
          .map((w) => (
            <SentenceBox key={w.wordId} word={w} onSaved={onSaved} />
          ))}
      </div>

      {sentences.length > 0 && (
        <section aria-labelledby="sentence-list-title" className="space-y-2">
          <h2 id="sentence-list-title" className="font-semibold">
            {tr.sentences.todayList}
          </h2>
          <ol className="space-y-2">
            {sentences.map((s) => (
              <li key={s.id} className="rounded-xl border border-border bg-surface p-3">
                {s.lemma && (
                  <TappableText context="sentences" className="mr-2 rounded bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                    {s.lemma}
                  </TappableText>
                )}
                <TappableText context="sentences" data-tap-sentence>
                  {s.text}
                </TappableText>
                {s.feedback && <SentenceFeedback text={s.text} feedback={s.feedback} />}
              </li>
            ))}
          </ol>
          {aiEnabled && unchecked > 0 && (
            <button
              type="button"
              onClick={check}
              disabled={checking}
              className="min-h-11 w-full rounded-xl bg-accent px-5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {checking ? tr.sentences.checking : tr.sentences.check(unchecked)}
            </button>
          )}
          {checkMessage && (
            <p role={checkMessage.ok ? "status" : "alert"} className={`text-sm ${checkMessage.ok ? "text-success" : "text-warning"}`}>
              {checkMessage.text}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function SentenceBox({
  word,
  onSaved,
}: {
  word: SentenceWord;
  onSaved: (s: SavedSentence, count: number, xp: number) => void;
}) {
  const router = useRouter();
  // Kontrolsüz alan: sayfa tam yüklenmeden (hidrasyon öncesi) yazılan metin de kaybolmaz.
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const hydrated = useHydrated();
  const id = `sentence-${word.wordId}`;
  const formRef = useRef<HTMLFormElement>(null);
  // Telefon klavyesi açıkken kelime, yazı alanı ve Kaydet düğmesi görünür kalsın.
  useKeepInView(formRef);

  const submit = () => {
    const text = textRef.current?.value ?? "";
    if (!text.trim()) return;
    setError(false);
    startTransition(async () => {
      const res = await saveSentenceAction({ wordId: word.wordId, text });
      if (!res.ok) {
        setError(true);
        return;
      }
      if (textRef.current) textRef.current.value = "";
      onSaved(res.result.sentence, res.result.count, res.result.xpGained);
      if (res.result.dayJustCompleted) router.push("/?celebrate=1");
    });
  };

  return (
    <form
      ref={formRef}
      className="grid gap-3 rounded-2xl border border-border bg-surface p-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="space-y-2">
        <label htmlFor={id} className="block font-semibold">
          <TappableText context="sentences">{word.lemma}</TappableText>
          <span className="ml-2 text-sm font-normal text-muted">{word.meanings.join(", ")}</span>
        </label>
        <textarea
          id={id}
          ref={textRef}
          name="text"
          required
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
          rows={3}
          maxLength={SENTENCE_MAX_LENGTH}
          lang="en"
          autoCapitalize="sentences"
          placeholder={tr.sentences.placeholder(word.lemma)}
          className="w-full rounded-xl border border-border bg-background p-3 text-base"
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {tr.sentences.saveError}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !hydrated}
          className="min-h-11 rounded-xl bg-accent px-5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {pending ? tr.sentences.saving : tr.sentences.save}
        </button>
      </div>
      <aside className="rounded-xl bg-surface-hover p-3 text-sm" aria-label={tr.sentences.exampleLabel}>
        <p className="mb-1 text-xs font-medium text-muted">{tr.sentences.exampleLabel}</p>
        {word.example_en ? (
          <>
            <TappableText as="p" context="sentences">
              {word.example_en}
            </TappableText>
            {word.example_tr && <p className="mt-1 text-muted">{word.example_tr}</p>}
          </>
        ) : (
          <p className="text-muted">{tr.sentences.noExample}</p>
        )}
      </aside>
    </form>
  );
}
