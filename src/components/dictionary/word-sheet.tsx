"use client";

import { useEffect, useRef, useState } from "react";
import { useSpeech } from "@/hooks/use-speech";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { AddToDeckResult, LookupResult } from "@/lib/reading/dictionary-server";

const t = tr.reader.word;

export type SheetState = { word: string; sentence: string; result: LookupResult | null; lang?: "en" | "de" };

export type AddInput = {
  word: string;
  sentence: string;
  lookup: { lemma: string; pos: string | null; meanings: string[]; definition: string | null; sentenceTr: string | null } | null;
};

function failText(reason: Exclude<LookupResult, { ok: true }>["reason"], lang: "en" | "de"): string {
  switch (reason) {
    case "disabled":
      return t.disabled;
    case "dictionary_limit":
      return t.limit;
    case "not_found":
      return lang === "de" ? t.notFoundDe : t.notFound;
    default:
      return aiFailText(reason);
  }
}

function addText(res: AddToDeckResult | null): { ok: boolean; text: string } {
  if (!res) return { ok: false, text: t.addFailed };
  if (res.status === "created") return { ok: true, text: t.created };
  if (res.status === "prioritized") return { ok: true, text: t.prioritized };
  if (res.status === "already") return { ok: true, text: t.already };
  return { ok: false, text: t.noMeaning };
}

/**
 * Kelimeye dokununca alttan açılan TEK pencere (SPEC 5.10, 8.1, 8.2): anlam, telaffuz, "Desteme ekle".
 * Uygulamanın her yerinde DictionaryProvider üzerinden açılır.
 */
export function WordSheet({
  state,
  accent,
  onClose,
  addAction,
}: {
  state: SheetState;
  accent: string;
  onClose: () => void;
  /** "Desteme ekle": kaynak ve ekran bilgisini sağlayıcı ekler. */
  addAction: (input: AddInput) => Promise<AddToDeckResult | null>;
}) {
  const { supported, speak } = useSpeech(accent);
  const heading = useRef<HTMLHeadingElement>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<{ ok: boolean; text: string } | null>(null);
  const info = state.result?.ok ? state.result.info : null;
  const lang = state.lang ?? "en";

  useEffect(() => {
    heading.current?.focus();
  }, [state.word]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const add = async () => {
    setAdding(true);
    const res = await addAction({
      word: state.word,
      sentence: state.sentence,
      lookup: info
        ? { lemma: info.lemma, pos: info.pos, meanings: info.meanings, definition: info.definition, sentenceTr: info.sentenceTr }
        : null,
    });
    setAdding(false);
    setAdded(addText(res));
  };

  return (
    <div
      role="dialog"
      aria-labelledby="word-sheet-title"
      className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-h-[70dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-surface p-4 shadow-lg [overflow-wrap:anywhere] md:bottom-4 md:rounded-2xl"
      data-testid="word-sheet"
      data-no-tap
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 ref={heading} id="word-sheet-title" tabIndex={-1} lang={lang} className="text-xl font-semibold outline-none">
            {state.word}
            {info && info.lemma.toLowerCase() !== state.word.toLowerCase() && <span className="ml-2 text-base text-muted">({info.lemma})</span>}
          </h2>
          {info && <p className="text-xs text-muted">{t.from[info.from]}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 min-w-11 rounded-xl border border-border px-3 text-sm hover:bg-surface-hover"
        >
          {t.close}
        </button>
      </div>

      <div className="mt-3 space-y-2" aria-live="polite">
        {state.result === null && <p className="text-muted">{t.loading}</p>}
        {state.result && !state.result.ok && <p className="text-sm text-danger">{failText(state.result.reason, lang)}</p>}
        {info && (
          <>
            <ul className="list-disc pl-5" data-testid="word-meanings">
              {info.meanings.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            {info.definition && (
              <p className="text-sm">
                <span className="text-muted">{t.definition}: </span>
                <span lang="en">{info.definition}</span>
              </p>
            )}
          </>
        )}
        {state.sentence && (
          <p lang={lang} className="rounded-xl bg-surface-hover p-2 text-sm italic">
            {state.sentence}
          </p>
        )}
        {info?.sentenceTr && (
          <p className="text-sm">
            <span className="text-muted">{t.sentenceTr}: </span>
            {info.sentenceTr}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {supported && (
          <button
            type="button"
            onClick={() => speak(info?.lemma ?? state.word)}
            className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium hover:bg-surface-hover"
          >
            {t.listen}
          </button>
        )}
        {info?.inDeck ? (
          <span className="inline-flex min-h-11 items-center rounded-xl bg-success/15 px-4 text-sm text-success">{t.inDeck}</span>
        ) : lang === "de" && !info ? null : (
          <button
            type="button"
            onClick={add}
            disabled={adding || state.result === null || added?.ok === true}
            className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {adding ? t.adding : t.add}
          </button>
        )}
      </div>
      {added && (
        <p role="status" className={`mt-2 text-sm ${added.ok ? "text-success" : "text-danger"}`}>
          {added.text}
        </p>
      )}
    </div>
  );
}
