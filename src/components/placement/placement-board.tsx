"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { savePlacementAction } from "@/app/(app)/placement/actions";
import { tr } from "@/i18n/tr";
import { diffChoices, initialChoices, type PlacementChoice, setAll } from "@/lib/placement";
import type { PlacementWord } from "@/lib/placement-server";

type Props = { page: number; pages: number; total: number; words: PlacementWord[] };

// Telefonda hızlı kullanım: her satırda iki büyük buton, sayfa başına toplu kısayollar.
export function PlacementBoard({ page, pages, words }: Props) {
  const router = useRouter();
  const [choices, setChoices] = useState<Record<number, PlacementChoice>>(() => initialChoices(words));
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const knownCount = useMemo(() => Object.values(choices).filter((c) => c === "known").length, [choices]);
  const isLast = page >= pages;

  const choose = (id: number, choice: PlacementChoice) => setChoices((prev) => ({ ...prev, [id]: choice }));

  const save = (target: "prev" | "next" | "finish") => {
    setError(false);
    startTransition(async () => {
      const diff = diffChoices(words, choices);
      const result = await savePlacementAction({ ...diff, finish: target === "finish" });
      if (!result.ok) {
        setError(true);
        return;
      }
      if (target === "finish") router.push("/");
      else router.push(`/placement?page=${target === "next" ? page + 1 : page - 1}`);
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
      {bulk}

      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {words.map((w) => {
          const choice = choices[w.id];
          return (
            <li key={w.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold" lang="en">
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
      {error && (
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
            onClick={() => save("prev")}
            className="min-h-12 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
          >
            ← {tr.placement.prev}
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => save(isLast ? "finish" : "next")}
          className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? tr.placement.saving : isLast ? tr.placement.saveFinish : tr.placement.saveNext}
        </button>
        {!isLast && (
          <button
            type="button"
            disabled={pending}
            onClick={() => save("finish")}
            className="min-h-12 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-hover disabled:opacity-60"
          >
            {tr.placement.saveStop}
          </button>
        )}
      </div>
    </div>
  );
}
