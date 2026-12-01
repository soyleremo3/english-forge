"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveIeltsGoalAction } from "@/app/(app)/ielts/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { formatBand } from "@/lib/ielts/band";
import { IELTS_BAND_LIMITS } from "@/lib/settings";

const t = tr.ielts.goal;

const BAND_OPTIONS: number[] = [];
for (let b = IELTS_BAND_LIMITS.min; b <= IELTS_BAND_LIMITS.max; b += 0.5) BAND_OPTIONS.push(b);

const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";

/**
 * Sınav tarihi ve hedef band (SPEC 9.1). Tarih yoksa geri sayım yerine "Tarih belirle".
 * Özet satırları sunucuda hesaplanır (kalan gün, biçimli tarih); burada yalnızca gösterilir ve düzenlenir.
 */
export function IeltsGoal({
  date,
  band,
  daysLeft,
  dateLabel,
}: {
  date: string | null;
  band: number | null;
  daysLeft: number | null;
  dateLabel: string | null;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<"saved" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (form: HTMLFormElement) => {
    const data = new FormData(form);
    setStatus(null);
    startTransition(async () => {
      const res = await saveIeltsGoalAction(data);
      setStatus(res.ok ? "saved" : "failed");
      if (res.ok) {
        setEditing(false);
        router.refresh();
      }
    });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="ielts-goal">
      <h2 className="text-lg font-semibold">{t.title}</h2>
      {date && daysLeft !== null ? (
        <div>
          <p className="text-3xl font-semibold tabular-nums" data-testid="ielts-countdown">
            {t.daysLeft(daysLeft)}
          </p>
          {dateLabel && <p className="text-sm text-muted">{t.examOn(dateLabel)}</p>}
        </div>
      ) : (
        <p className="text-muted">{t.noDate}</p>
      )}
      <p className="text-sm" data-testid="ielts-target">
        {band !== null ? t.target(formatBand(band)) : t.noTarget}
      </p>
      {status === "saved" && !editing && (
        <p role="status" className="text-sm text-success">
          {t.saved}
        </p>
      )}

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ielts-date" className="block text-sm font-medium">
                {t.dateLabel}
              </label>
              <input id="ielts-date" name="date" type="date" defaultValue={date ?? ""} className={inputClass} />
              <p className="text-xs text-muted">{t.dateHint}</p>
            </div>
            <div className="space-y-1">
              <label htmlFor="ielts-band" className="block text-sm font-medium">
                {t.bandLabel}
              </label>
              <select id="ielts-band" name="band" defaultValue={band === null ? "" : String(band)} className={inputClass}>
                <option value="">{t.bandNone}</option>
                {BAND_OPTIONS.map((b) => (
                  <option key={b} value={String(b)}>
                    {formatBand(b)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {status === "failed" && (
            <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {t.failed}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending || !hydrated}
              className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {t.save}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-11 rounded-xl border border-border px-4 font-medium hover:bg-surface-hover"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setStatus(null);
            setEditing(true);
          }}
          disabled={!hydrated}
          className="min-h-11 rounded-xl border border-accent/40 bg-accent-soft px-4 font-medium text-accent disabled:opacity-60"
        >
          {date ? t.edit : t.setDate}
        </button>
      )}
    </section>
  );
}
