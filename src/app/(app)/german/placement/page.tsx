import Link from "next/link";
import { Suspense } from "react";
import { PlacementBoard } from "@/components/placement/placement-board";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getDePlacementStatus, loadDePlacementPage } from "@/lib/de/de-placement-server";

const t = tr.german.placement;
type Search = Promise<{ page?: string }>;

// Almanca seviye tespiti (docs/DE_SPEC.md 16): ilk 300 kelime, 30'lu sayfalar; kaldığı sayfadan devam eder.
export default function GermanPlacementPage({ searchParams }: { searchParams: Search }) {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Loader({ searchParams }: { searchParams: Search }) {
  const [{ page }, { supabase, userId }] = await Promise.all([searchParams, requireUser()]);
  const start = page ?? (await getDePlacementStatus(supabase, userId).then((s) => (s.completed ? 1 : s.nextPage)));
  const data = await loadDePlacementPage(supabase, userId, start);
  if (data.total === 0) return <p className="rounded-xl bg-surface-hover p-4">{t.empty}</p>;
  return <PlacementBoard key={data.page} {...data} lang="de" />;
}
