"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { requestJournalFeedbackAction } from "@/app/(app)/journal/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { AiFailReason } from "@/lib/ai-task";

/** Gönderilmemiş (ya da yapay zekâ hata vermiş) yazı için sonradan geri bildirim isteği. */
export function RequestFeedbackButton({ id, initialError }: { id: number; initialError?: AiFailReason }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [error, setError] = useState<AiFailReason | undefined>(initialError);
  const [pending, startTransition] = useTransition();

  const send = () => {
    setError(undefined);
    startTransition(async () => {
      const res = await requestJournalFeedbackAction(id);
      if (res && !res.ok) {
        setError(res.reason);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="rounded-xl bg-warning/10 px-4 py-3 text-sm">
          {aiFailText(error, tr.journal.savedNoFeedback)}
        </p>
      )}
      <p className="text-xs text-muted">{tr.journal.privacy}</p>
      <button
        type="button"
        onClick={send}
        disabled={pending || !hydrated}
        className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {pending ? tr.journal.sending : tr.journal.requestFeedback}
      </button>
    </div>
  );
}
