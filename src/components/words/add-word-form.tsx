"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { addManualWordAction, suggestWordAction } from "@/app/(app)/words/actions";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import { useHydrated } from "@/hooks/use-hydrated";
import { CEFR_LEVELS, POS_VALUES } from "@/lib/words/enriched-word";

const FIELD_NAMES = ["lemma", "pos", "meanings", "alternatives", "definition", "exampleEn", "exampleTr", "cefr"] as const;
type Fields = Record<(typeof FIELD_NAMES)[number], string>;

/** Formun güncel değerleri. Kontrolsüz alanlar: sayfa tam yüklenmeden yazılan metin de kaybolmaz. */
function readFields(form: HTMLFormElement): Fields {
  const data = new FormData(form);
  return Object.fromEntries(FIELD_NAMES.map((n) => [n, String(data.get(n) ?? "")])) as Fields;
}

function writeFields(form: HTMLFormElement, values: Partial<Fields>) {
  for (const [name, value] of Object.entries(values)) {
    const el = form.elements.namedItem(name);
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = value ?? "";
  }
}

const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";

export function AddWordForm({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [existingId, setExistingId] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggest] = useTransition();

  const suggest = () => {
    setMessage(null);
    const form = formRef.current;
    if (!form) return;
    startSuggest(async () => {
      const res = await suggestWordAction(readFields(form).lemma);
      if (res.ok) {
        writeFields(form, res.fields);
        setMessage({ ok: true, text: tr.words.form.aiFilled });
      } else {
        setMessage({
          ok: false,
          text: res.error === "invalid" ? tr.words.form.aiInvalid : aiFailText(res.reason, tr.words.form.aiFillManually),
        });
      }
    });
  };

  const submit = () => {
    const form = formRef.current;
    if (!form) return;
    const fields = readFields(form);
    setMessage(null);
    setExistingId(null);
    startTransition(async () => {
      const res = await addManualWordAction({
        lemma: fields.lemma,
        pos: (POS_VALUES as readonly string[]).includes(fields.pos) ? (fields.pos as (typeof POS_VALUES)[number]) : null,
        meanings: fields.meanings,
        alternatives: fields.alternatives,
        definition: fields.definition,
        exampleEn: fields.exampleEn,
        exampleTr: fields.exampleTr,
        cefr: (CEFR_LEVELS as readonly string[]).includes(fields.cefr) ? (fields.cefr as (typeof CEFR_LEVELS)[number]) : null,
      });
      if (!res.ok) {
        setMessage({ ok: false, text: tr.words.form.errors[res.error] });
        return;
      }
      if (res.existed) {
        setExistingId(res.id);
        setMessage({ ok: false, text: tr.words.form.exists });
        return;
      }
      router.push(`/words/${res.id}?added=1`);
    });
  };

  return (
    <form
      ref={formRef}
      className="space-y-4 rounded-2xl border border-border bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="space-y-1">
        <label htmlFor="add-lemma" className="block font-medium">
          {tr.words.form.lemma}
        </label>
        <div className="flex gap-2">
          <input
            id="add-lemma"
            name="lemma"
            required
            maxLength={100}
            lang="en"
            autoCapitalize="none"
            autoComplete="off"
            className={inputClass}
          />
          {aiEnabled && (
            <button
              type="button"
              onClick={suggest}
              disabled={suggesting}
              className="min-h-11 shrink-0 rounded-xl border border-accent/40 bg-accent-soft px-4 text-sm font-medium text-accent disabled:opacity-60"
            >
              {suggesting ? tr.words.form.aiFilling : tr.words.form.aiFill}
            </button>
          )}
        </div>
        {!aiEnabled && <p className="text-xs text-muted">{tr.words.form.aiOff}</p>}
      </div>

      <div className="space-y-1">
        <label htmlFor="add-meanings" className="block font-medium">
          {tr.words.form.meanings}
        </label>
        <input id="add-meanings" name="meanings" required maxLength={200} className={inputClass} />
        <p className="text-xs text-muted">{tr.words.edit.meaningsHint}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="add-pos" className="block font-medium">
            {tr.words.form.pos}
          </label>
          <select id="add-pos" name="pos" className={inputClass}>
            <option value="">—</option>
            {POS_VALUES.map((p) => (
              <option key={p} value={p}>
                {tr.pos[p] ?? p}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="add-cefr" className="block font-medium">
            {tr.words.form.cefr}
          </label>
          <select id="add-cefr" name="cefr" className={inputClass}>
            <option value="">—</option>
            {CEFR_LEVELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="add-alts" className="block font-medium">
          {tr.words.form.alternatives}
        </label>
        <input
          id="add-alts"
          name="alternatives"
          maxLength={300}
          lang="en"
          autoCapitalize="none"
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="add-def" className="block font-medium">
          {tr.words.form.definition}
        </label>
        <input id="add-def" name="definition" maxLength={200} lang="en" className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="add-ex-en" className="block font-medium">
          {tr.words.form.exampleEn}
        </label>
        <input id="add-ex-en" name="exampleEn" maxLength={200} lang="en" className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="add-ex-tr" className="block font-medium">
          {tr.words.form.exampleTr}
        </label>
        <input id="add-ex-tr" name="exampleTr" maxLength={220} className={inputClass} />
      </div>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 text-sm ${message.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}
        >
          {message.text}
          {existingId !== null && (
            <>
              {" "}
              <Link href={`/words/${existingId}`} className="font-medium underline">
                {tr.words.form.openExisting}
              </Link>
            </>
          )}
        </p>
      )}
      <p className="text-xs text-muted">{tr.words.form.queueHint}</p>
      <button
        type="submit"
        disabled={pending || !hydrated}
        className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {pending ? tr.words.form.saving : tr.words.form.save}
      </button>
    </form>
  );
}
