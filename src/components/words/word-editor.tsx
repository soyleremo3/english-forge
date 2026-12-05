"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  addAlternativeAction,
  removeAlternativeAction,
  resetWordAction,
  setSuspendedAction,
  undoTooEasyWordAction,
  updateMeaningsAction,
  type WordActionResult,
} from "@/app/(app)/words/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import type { BankStatus } from "@/lib/word-bank";

type Props = {
  wordId: number;
  meanings: string[];
  catalogMeanings: string[];
  customized: boolean;
  builtinAlternatives: string[];
  alternatives: string[];
  status: BankStatus;
  hasCard: boolean;
  /** "Çok kolay" işaretlendiği gün (biçimli), yoksa null (SPEC 5.2b) */
  tooEasyOn: string | null;
};

const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
const secondaryButton =
  "min-h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-hover disabled:opacity-60";

export function WordEditor(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const hydrated = useHydrated();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Kontrolsüz alanlar: sayfa tam yüklenmeden yazılan metin de kaybolmaz.
  const meaningRef = useRef<HTMLInputElement>(null);
  const altRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const act = (fn: () => Promise<WordActionResult>, okText: string, after?: () => void) => {
    setMessage(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setMessage({ ok: true, text: okText });
        after?.();
        router.refresh();
      } else {
        setMessage({ ok: false, text: res.error === "invalid" ? tr.words.edit.invalid : tr.words.edit.failed });
      }
    });
  };

  const suspended = props.status === "suspended";

  return (
    <div className="space-y-4">
      <form
        className="space-y-2 rounded-2xl border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => updateMeaningsAction(props.wordId, meaningRef.current?.value ?? ""), tr.words.edit.meaningsSaved);
        }}
      >
        <label htmlFor="word-meanings" className="block font-semibold">
          {tr.words.edit.meanings}
        </label>
        <input
          id="word-meanings"
          ref={meaningRef}
          defaultValue={props.meanings.join(", ")}
          className={inputClass}
          maxLength={200}
          aria-describedby="word-meanings-hint"
        />
        <p id="word-meanings-hint" className="text-xs text-muted">
          {tr.words.edit.meaningsHint}
          {props.customized && ` ${tr.words.edit.catalog(props.catalogMeanings.join(", "))}`}
        </p>
        <button
          type="submit"
          disabled={pending || !hydrated}
          className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {tr.words.edit.saveMeanings}
        </button>
      </form>

      <form
        className="space-y-2 rounded-2xl border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          act(
            () => addAlternativeAction(props.wordId, altRef.current?.value ?? ""),
            tr.words.edit.altAdded,
            () => {
              if (altRef.current) altRef.current.value = "";
            },
          );
        }}
      >
        <label htmlFor="word-alt" className="block font-semibold">
          {tr.words.edit.alternatives}
        </label>
        <p className="text-xs text-muted">{tr.words.edit.alternativesHint}</p>
        {(props.builtinAlternatives.length > 0 || props.alternatives.length > 0) && (
          <ul className="flex flex-wrap gap-2">
            {props.builtinAlternatives.map((a) => (
              <li key={`b-${a}`} className="rounded-full bg-surface-hover px-3 py-1 text-sm" lang="en">
                {a}
              </li>
            ))}
            {props.alternatives.map((a) => (
              <li key={`u-${a}`} className="flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-sm" lang="en">
                {a}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => removeAlternativeAction(props.wordId, a), tr.words.edit.altRemoved)}
                  className="ml-1 rounded-full px-1 text-muted hover:text-danger"
                  aria-label={tr.words.edit.removeAlt(a)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input
            id="word-alt"
            ref={altRef}
            className={inputClass}
            maxLength={60}
            lang="en"
            autoCapitalize="none"
            placeholder={tr.words.edit.altPlaceholder}
          />
          <button type="submit" disabled={pending || !hydrated} className={secondaryButton}>
            {tr.words.edit.addAlt}
          </button>
        </div>
      </form>

      {props.status === "known" && (
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-4" data-testid="too-easy-bank">
          {props.tooEasyOn && <p className="text-sm">{tr.tooEasy.bankNote(props.tooEasyOn)}</p>}
          <p className="text-sm text-muted">{tr.tooEasy.bankUndoHint}</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => undoTooEasyWordAction(props.wordId), tr.tooEasy.bankUndone)}
            className={secondaryButton}
          >
            {tr.tooEasy.bankUndo}
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {props.status !== "known" && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              act(
                () => setSuspendedAction(props.wordId, !suspended),
                suspended ? tr.words.edit.unsuspended : tr.words.edit.suspendedDone,
              )
            }
            className={secondaryButton}
          >
            {suspended ? tr.words.edit.unsuspend : tr.words.edit.suspend}
          </button>
        )}
        {props.hasCard &&
          (confirmReset ? (
            <span className="flex flex-wrap items-center gap-2 rounded-xl bg-danger/10 p-2">
              <span className="text-sm text-danger">{tr.words.edit.resetConfirm}</span>
              <button
                type="button"
                disabled={pending}
                onClick={() => act(() => resetWordAction(props.wordId), tr.words.edit.resetDone, () => setConfirmReset(false))}
                className="min-h-11 rounded-xl bg-danger px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {tr.words.edit.resetYes}
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className={secondaryButton}>
                {tr.words.edit.cancel}
              </button>
            </span>
          ) : (
            <button type="button" disabled={pending} onClick={() => setConfirmReset(true)} className={secondaryButton}>
              {tr.words.edit.reset}
            </button>
          ))}
      </div>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 text-sm ${message.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
