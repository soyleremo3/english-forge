"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveDePlacementAction } from "@/app/(app)/german/actions";
import { savePlacementAction } from "@/app/(app)/placement/actions";
import { tr } from "@/i18n/tr";
import { diffChoices, initialChoices, type PlacementChoice, type PlacementItem, setAll } from "@/lib/placement";
import type { PlacementWord } from "@/lib/placement-server";

type Props = { page: number; pages: number; total: number; words: PlacementWord[]; lang?: "en" | "de" };

/** Dil başına kayıt eylemi ve adresler (İngilizce varsayılan; Almanca DE_SPEC 16). */
const LANG = {
  en: { save: savePlacementAction, base: "/placement", home: "/" },
  de: { save: saveDePlacementAction, base: "/german/placement", home: "/german" },
} as const;

/** İşaretten sonra otomatik kayda kadar beklenen süre (SPEC 5.2). */
const AUTOSAVE_MS = 500;

type SaveState = "idle" | "saving" | "saved" | "error";

// Telefonda hızlı kullanım: her satırda iki büyük buton, sayfa başına toplu kısayollar.
// Her işaret kısa gecikmeyle kaydedilir; sayfa yarıda kapansa da kaybolmaz.
export function PlacementBoard({ page, pages, words, lang = "en" }: Props) {
  const cfg = LANG[lang];
  const router = useRouter();
  const [choices, setChoices] = useState<Record<number, PlacementChoice>>(() => initialChoices(words));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [pending, startTransition] = useTransition();
  const knownCount = useMemo(() => Object.values(choices).filter((c) => c === "known").length, [choices]);
  const isLast = page >= pages;

  // Sunucudaki son durum: fark buna göre hesaplanır. Kayıtlar sırayla gider (son durum kazanır).
  const saved = useRef<PlacementItem[]>(words.map((w) => ({ id: w.id, state: w.state })));
  const latest = useRef(choices);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(
    (extra: { page?: number; complete?: boolean } = {}): Promise<boolean> => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      const run = async (): Promise<boolean> => {
        const snapshot = latest.current;
        const diff = diffChoices(saved.current, snapshot);
        const changed = diff.known.length > 0 || diff.unknown.length > 0;
        if (!changed && extra.page === undefined && !extra.complete) return true;
        setSaveState("saving");
        const result = await cfg.save({
          ...diff,
          page: extra.page ?? page,
          complete: extra.complete ?? false,
        }).catch(() => ({ ok: false }));
        if (!result.ok) {
          setSaveState("error");
          return false;
        }
        saved.current = saved.current.map((item) =>
          item.state === "locked" ? item : { id: item.id, state: snapshot[item.id] ?? item.state },
        );
        setSaveState("saved");
        return true;
      };
      chain.current = chain.current.then(run, run);
      return chain.current;
    },
    [page, cfg],
  );

  // İşaret değişince kısa gecikmeyle kaydet.
  useEffect(() => {
    latest.current = choices;
    const diff = diffChoices(saved.current, choices);
    if (diff.known.length === 0 && diff.unknown.length === 0) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void send(), AUTOSAVE_MS);
  }, [choices, send]);

  // Sayfa gizlenince, kapanınca ya da başka sayfaya geçilince (ör. "Bugün'e dön") bekleyen kaydı hemen gönder.
  useEffect(() => {
    const flush = () => {
      if (timer.current) void send();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [send]);

  const choose = (id: number, choice: PlacementChoice) => setChoices((prev) => ({ ...prev, [id]: choice }));

  const go = (target: "prev" | "next" | "finish" | "stop") => {
    startTransition(async () => {
      const ok =
        target === "next"
          ? await send({ page: page + 1 })
          : target === "finish"
            ? await send({ page, complete: true })
            : await send();
      if (!ok) return;
      if (target === "finish" || target === "stop") router.push(cfg.home);
      else router.push(`${cfg.base}?page=${target === "next" ? page + 1 : page - 1}`);
    });
  };

  const bulk = (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => setChoices(setAll(words, "known"))}
        className="min-h-12 rounded-xl border border-success/40 bg-success/10 px-3 py-2 font-medium text-success hover:bg-success/20"
      >
        {tr.placement.allKnown}
      </button>
      <button
        type="button"
        onClick={() => setChoices(setAll(words, "unknown"))}
        className="min-h-12 rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:bg-surface-hover"
      >
        {tr.placement.allUnknown}
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between text-sm text-muted tabular-nums">
        <span>{tr.placement.pageOf(page, pages)}</span>
        <span aria-live="polite">{tr.placement.knownCount(knownCount)}</span>
      </div>
      <p className="text-xs text-muted" aria-live="polite" data-testid="placement-save-state">
        {saveState === "saving"
          ? tr.placement.saving
          : saveState === "saved"
            ? tr.placement.saved
            : saveState === "error"
              ? ""
              : tr.placement.autosave}
      </p>
      {bulk}

      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {words.map((w) => {
          const choice = choices[w.id];
          return (
            <li key={w.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold" lang={lang}>
                  {w.lemma}
                  {w.pos && <span className="ml-2 text-xs font-normal text-muted">{tr.pos[w.pos] ?? w.pos}</span>}
                </p>
                <p className="truncate text-sm text-muted">{w.meanings.join(", ")}</p>
              </div>
              {w.state === "locked" ? (
                <span className="shrink-0 rounded-full bg-surface-hover px-3 py-1 text-xs text-muted">
                  {tr.placement.locked}
                </span>
              ) : (
                <div className="flex shrink-0 gap-2" role="group" aria-label={w.lemma}>
                  <button
                    type="button"
                    aria-pressed={choice === "known"}
                    onClick={() => choose(w.id, "known")}
                    className={`min-h-12 min-w-[5.5rem] rounded-xl px-3 text-sm font-semibold ${
                      choice === "known"
                        ? "bg-success text-white"
                        : "border border-border bg-surface text-foreground hover:bg-surface-hover"
                    }`}
                  >
                    {tr.placement.know}
                  </button>
                  <button
                    type="button"
                    aria-pressed={choice === "unknown"}
                    onClick={() => choose(w.id, "unknown")}
                    className={`min-h-12 min-w-[5.5rem] rounded-xl px-3 text-sm font-semibold ${
                      choice === "unknown"
                        ? "bg-foreground text-background"
                        : "border border-border bg-surface text-foreground hover:bg-surface-hover"
                    }`}
                  >
                    {tr.placement.dontKnow}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {bulk}
      {saveState === "error" && (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {tr.placement.saveError}
        </p>
      )}
      {/* Telefonda alt menünün hemen üstüne yapışık: uzun sayfada sona kaydırmadan kaydedilir. */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-wrap gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:border-0 md:px-0">
        {page > 1 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => go("prev")}
            className="min-h-12 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
          >
            ← {tr.placement.prev}
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => go(isLast ? "finish" : "next")}
          className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {isLast ? tr.placement.finish : tr.placement.next}
        </button>
        {!isLast && (
          <button
            type="button"
            disabled={pending}
            onClick={() => go("stop")}
            className="min-h-12 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-hover disabled:opacity-60"
          >
            {tr.placement.stop}
          </button>
        )}
      </div>
    </div>
  );
}
