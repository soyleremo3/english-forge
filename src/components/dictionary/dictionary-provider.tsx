"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { dictionaryAddAction, dictionaryLookupAction } from "@/app/(app)/dictionary/actions";
import type { DeckSource, DictionaryContext } from "@/lib/reading/deck-note";
import { type AddInput, type SheetState, WordSheet } from "./word-sheet";

// Her yerde sözlük (SPEC 5.10): uygulamada TEK sözlük kartı. Okuyucu, video ve TappableText buradan açar.

export type OpenWordInput = {
  word: string;
  sentence: string;
  /** "Desteme ekle" kaynağı: kitap 'book', video 'video', diğer yerler 'manual'. */
  source?: DeckSource;
  /** Not önekindeki ekran adı. */
  context: DictionaryContext;
  /** Metnin dili; Almanca yalnızca Almanca bankada aranır (DE_SPEC 10). Varsayılan İngilizce. */
  lang?: "en" | "de";
};

type DictionaryApi = { openWord: (input: OpenWordInput) => void; close: () => void };

const DictionaryContextValue = createContext<DictionaryApi | null>(null);

export function DictionaryProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<
    (SheetState & { source: DeckSource; context: DictionaryContext; lang: "en" | "de" }) | null
  >(null);
  const [accent, setAccent] = useState("en-US");
  const seq = useRef(0);

  const openWord = useCallback(({ word, sentence, source = "manual", context, lang = "en" }: OpenWordInput) => {
    const id = ++seq.current;
    setSheet({ word, sentence, result: null, source, context, lang });
    void dictionaryLookupAction({ word, sentence, lang }).then(({ result, accent: a }) => {
      if (id !== seq.current) return;
      setAccent(a);
      setSheet((s) => (s && s.word === word && s.sentence === sentence ? { ...s, result } : s));
    });
  }, []);

  const close = useCallback(() => {
    seq.current++;
    setSheet(null);
  }, []);

  const api = useMemo(() => ({ openWord, close }), [openWord, close]);

  const add = useCallback(
    (input: AddInput) =>
      sheet
        ? dictionaryAddAction({ ...input, source: sheet.source, context: sheet.context, lang: sheet.lang })
        : Promise.resolve(null),
    [sheet],
  );

  return (
    <DictionaryContextValue.Provider value={api}>
      {children}
      {sheet && (
        <WordSheet key={`${sheet.word}:${sheet.sentence}`} state={sheet} accent={accent} onClose={close} addAction={add} />
      )}
    </DictionaryContextValue.Provider>
  );
}

/** Sağlayıcı yoksa (ör. birim testi) sessizce hiçbir şey yapmaz. */
export function useDictionary(): DictionaryApi {
  return useContext(DictionaryContextValue) ?? NOOP;
}

const NOOP: DictionaryApi = { openWord: () => {}, close: () => {} };
