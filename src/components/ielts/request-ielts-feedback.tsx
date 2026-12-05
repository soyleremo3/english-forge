"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { requestIeltsFeedbackAction } from "@/app/(app)/ielts/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { AiFailReason } from "@/lib/ai-task";

const t = tr.ielts.attempt;

function message(reason: AiFailReason): string {
  if (reason === "disabled") return t.aiOff;
  return aiFailText(reason, t.saved);
}

/** Kaydedilmiş (geri bildirimi alınamamış) deneme için sonradan geri bildirim isteği (SPEC 9.1). */
export function RequestIeltsFeedback({ id, initialReason }: { id: string; initialReason?: AiFailReason }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [reason, setReason] = useState<AiFailReason | undefined>(initialReason);
  const [pending, startTransition] = useTransition();

  const send = () => {
    setReason(undefined);
    startTransition(async () => {
      const res = await requestIeltsFeedbackAction(id);
      if (!res.ok) {
        setReason(res.reason);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      {reason && (
        <p role="alert" className="rounded-xl bg-warning/10 px-4 py-3 text-sm">
          {message(reason)}
        </p>
      )}
      <p className="text-xs text-muted">{tr.ielts.write.privacy}</p>
      <button
        type="button"
        onClick={send}
        disabled={pending || !hydrated}
        className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {pending ? t.sending : t.request}
      </button>
    </div>
  );
}
