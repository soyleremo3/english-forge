"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { snoozeQuickCheckAction } from "@/app/(app)/quick-check/actions";
import { tr } from "@/i18n/tr";
import { QUICK_CHECK } from "@/lib/study/too-easy";

const t = tr.tooEasy.quick;

/** Bugün ekranındaki hızlı kontrol önerisi (SPEC 5.2a): "Başla / Şimdi değil". */
export function QuickCheckCard() {
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();
  if (hidden) return null;
  return (
    <section
      aria-labelledby="quick-check-title"
      data-testid="quick-check-card"
      className="space-y-3 rounded-2xl border border-accent/30 bg-accent-soft p-5"
    >
      <h2 id="quick-check-title" className="text-lg font-semibold">
        {t.cardTitle}
      </h2>
      <p className="text-sm">{t.cardBody(QUICK_CHECK.size)}</p>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/quick-check"
          className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:opacity-90"
        >
          {t.start}
        </Link>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setHidden(true);
              await snoozeQuickCheckAction().catch(() => undefined);
            })
          }
          className="min-h-11 rounded-xl border border-border px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
        >
          {t.later}
        </button>
      </div>
    </section>
  );
}
