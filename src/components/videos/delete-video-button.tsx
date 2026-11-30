"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteVideoAction } from "@/app/(app)/videos/actions";
import { tr } from "@/i18n/tr";

const t = tr.videos.mine;

export function DeleteVideoButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const ok = await deleteVideoAction(id);
            setFailed(!ok);
            if (ok) router.refresh();
          })
        }
        className="min-h-11 rounded-xl border border-border px-3 text-sm hover:bg-surface-hover disabled:opacity-60"
      >
        {t.delete}
      </button>
      {failed && (
        <p role="alert" className="w-full text-sm text-danger">
          {t.deleteFailed}
        </p>
      )}
    </>
  );
}
