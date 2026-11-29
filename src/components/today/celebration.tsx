"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { tr } from "@/i18n/tr";
import { Confetti } from "./confetti";

const T = tr.celebration;

export type CelebrationSummary = {
  newWords: number;
  accuracy: number | null;
  minutes: number;
  xp: number;
};

type Props = {
  /** Çalışma günü; kutlama her gün için bir kez kendiliğinden açılır */
  date: string;
  streak: number;
  summary: CelebrationSummary;
  /** Bugün kazanılan rozet anahtarları */
  badges: string[];
  /** ?celebrate=1 ile açıldıysa daha önce görülmüş olsa da gösterilir */
  force?: boolean;
};

export const celebratedKey = (date: string) => `ef-celebrated:${date}`;

// Gün tamamlanınca kutlama (SPEC 4): konfeti (reduced-motion'da yok), günün özeti, XP ve yeni rozetler.
// Hangi akışla tamamlanırsa tamamlansın Bugün ekranına dönüldüğünde bir kez açılır.
export function Celebration({ date, streak, summary, badges, force = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.localStorage.getItem(celebratedKey(date)) === "1";
    } catch {
      seen = false;
    }
    if (force || !seen) {
      // localStorage yalnızca tarayıcıda okunabilir; açılış kararı mount sonrası verilir.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(true);
    }
  }, [date, force]);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  function close() {
    try {
      window.localStorage.setItem(celebratedKey(date), "1");
    } catch {
      // localStorage kapalı: kutlama yine kapanır.
    }
    setOpen(false);
    if (force) router.replace("/");
  }

  if (!open) return null;
  return (
    <>
      <Confetti />
      <section
        role="status"
        aria-live="polite"
        aria-labelledby="celebration-title"
        data-testid="celebration"
        className="rounded-2xl border border-success/40 bg-success/10 p-5"
      >
        <p className="text-3xl" aria-hidden="true">
          🎉
        </p>
        <h2 id="celebration-title" className="mt-2 text-xl font-semibold">
          {T.title}
        </h2>
        <p className="mt-1">{T.body(streak)}</p>

        <h3 className="mt-4 text-sm font-semibold text-muted">{T.summaryTitle}</h3>
        <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={T.newWords} value={String(summary.newWords)} />
          <Stat label={T.accuracy} value={summary.accuracy === null ? T.none : `%${summary.accuracy}`} />
          <Stat label={T.minutes} value={T.minutesValue(summary.minutes)} />
          <Stat label={T.xpLabel} value={T.xpValue(summary.xp)} />
        </dl>

        {badges.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-muted">{T.newBadges}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {badges.map((key) => (
                <li key={key} className="rounded-full border border-accent/30 bg-accent-soft px-3 py-1 text-sm font-medium">
                  <span aria-hidden="true">🏅 </span>
                  {tr.badges.names[key] ?? key}
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          ref={closeRef}
          type="button"
          onClick={close}
          className="mt-5 min-h-11 rounded-xl bg-success px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
        >
          {T.close}
        </button>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface/70 px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
