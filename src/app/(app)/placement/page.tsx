import Link from "next/link";
import { Suspense } from "react";
import { PlacementBoard } from "@/components/placement/placement-board";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getPlacementStatus, loadPlacementPage } from "@/lib/placement-server";

// Seviye tespiti (SPEC 5.2): NGSL'nin ilk 1.000 kelimesi, 50'li sayfalar; kaldığı sayfadan devam eder.
export default function PlacementPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return (
    <section className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← {tr.placement.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.placement.title}</h1>
      <p className="text-muted">{tr.placement.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <PlacementLoader searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function PlacementLoader({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [{ page }, { supabase, userId }] = await Promise.all([searchParams, requireUser()]);
  // Sayfa verilmediyse kaldığı sayfadan aç (SPEC 5.2); tamamlandıysa 1. sayfadan.
  const start = page ?? (await getPlacementStatus(supabase, userId).then((s) => (s.completed ? 1 : s.nextPage)));
  const data = await loadPlacementPage(supabase, userId, start);
  if (data.total === 0) return <p className="rounded-xl bg-surface-hover p-4">{tr.placement.empty}</p>;
  return <PlacementBoard key={data.page} {...data} />;
}
