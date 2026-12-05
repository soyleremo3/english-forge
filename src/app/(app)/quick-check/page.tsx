import Link from "next/link";
import { Suspense } from "react";
import { QuickCheckBoard } from "@/components/quick-check/quick-check-board";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadQuickCheckWords } from "@/lib/quick-check-server";

const t = tr.tooEasy.quick;

// Hızlı kontrol (SPEC 5.2a): kuyruk başındaki 20 kelime, "Biliyorum / Bilmiyorum".
export default function QuickCheckPage() {
  return (
    <section className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← {t.toToday}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <QuickCheckLoader />
      </Suspense>
    </section>
  );
}

async function QuickCheckLoader() {
  const { supabase } = await requireUser();
  const words = await loadQuickCheckWords(supabase);
  if (words.length === 0) return <p className="rounded-xl bg-surface-hover p-4">{t.empty}</p>;
  return <QuickCheckBoard initialWords={words} />;
}
