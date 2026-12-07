"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addExtraGroupAction } from "@/app/(app)/german/actions";
import { tr } from "@/i18n/tr";

// "Biraz daha çalış" (DE_SPEC 9): ek yeni kelime grubu ekler ve gruba gider.

export function ExtraGroupButton({ label }: { label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          const res = await addExtraGroupAction();
          if (!res) {
            setBusy(false);
            setError(true);
            return;
          }
          router.push(`/german/learn?extra=1&g=${res.groupIndex}`);
        }}
        className="w-full rounded-xl border border-border bg-surface p-4 text-left font-medium hover:bg-surface-hover disabled:opacity-60"
        data-testid="de-extra-group"
      >
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {tr.german.moreError}
        </p>
      )}
    </div>
  );
}
