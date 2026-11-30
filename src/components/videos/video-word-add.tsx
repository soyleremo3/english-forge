"use client";

import { useState } from "react";
import { addVideoWordAction, lookupVideoWordAction } from "@/app/(app)/videos/actions";
import { type SheetState, WordSheet } from "@/components/reader/word-sheet";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";

const t = tr.videos.word;
const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";

/**
 * Videodan kelime ekleme (SPEC 8.2): okuyucudaki sözlük ve "Desteme ekle" ile aynı yol; kaynak 'video'.
 */
export function VideoWordAdd({ accent }: { accent: string }) {
  const hydrated = useHydrated();
  const [sheet, setSheet] = useState<SheetState | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const word = String(data.get("word") ?? "").trim();
    const sentence = String(data.get("sentence") ?? "").trim();
    if (!word) return;
    setSheet({ word, sentence, result: null });
    const result = await lookupVideoWordAction({ word, sentence });
    setSheet((s) => (s && s.word === word ? { ...s, result } : s));
  };

  return (
    <section aria-labelledby="video-word-title" className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h2 id="video-word-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <form onSubmit={submit} className="space-y-2">
        <div className="space-y-1">
          <label htmlFor="video-word" className="text-sm font-medium">
            {t.word}
          </label>
          <input id="video-word" name="word" lang="en" autoComplete="off" autoCapitalize="none" maxLength={60} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="video-sentence" className="text-sm font-medium">
            {t.sentence}
          </label>
          <input id="video-sentence" name="sentence" lang="en" autoComplete="off" maxLength={400} className={inputClass} />
        </div>
        <button
          type="submit"
          disabled={!hydrated}
          className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium hover:bg-surface-hover disabled:opacity-60"
        >
          {t.submit}
        </button>
      </form>
      {sheet && <WordSheet key={sheet.word} state={sheet} accent={accent} onClose={() => setSheet(null)} addAction={addVideoWordAction} />}
    </section>
  );
}
