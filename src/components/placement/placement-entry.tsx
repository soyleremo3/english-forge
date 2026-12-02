import Link from "next/link";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getPlacementStatus } from "@/lib/placement-server";

/**
 * Seviye tespitine kalıcı giriş (SPEC 5.2): Kelimeler ve Ben sayfalarında.
 * Tamamlanmadıysa "Seviye tespiti (X/Y)" → kaldığı sayfa; tamamlandıysa "Yeniden yap" → 1. sayfa.
 */
export async function PlacementEntry() {
  const { supabase, userId } = await requireUser();
  const status = await getPlacementStatus(supabase, userId);
  const href = status.completed ? "/placement?page=1" : `/placement?page=${status.nextPage}`;
  return (
    <Link
      href={href}
      data-testid="placement-entry"
      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
    >
      <span className="min-w-0">
        <span className="block font-medium">
          {status.completed ? tr.placement.entryDone : tr.placement.entry(status.donePages, status.pages)}
        </span>
        <span className="block text-sm text-muted">
          {status.completed ? tr.placement.redoHint : tr.placement.entryHint}
        </span>
      </span>
      <span className="shrink-0 text-sm font-medium text-accent">
        {status.completed ? tr.placement.redo : tr.placement.continueCta} <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
