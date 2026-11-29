import Link from "next/link";
import { Suspense } from "react";
import { AddWordForm } from "@/components/words/add-word-form";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadSettings } from "@/lib/study-days";

// Elle kelime ekleme (SPEC 5.8). Yapay zekâ açıksa alanlar otomatik doldurulabilir.
export default function NewWordPage() {
  return (
    <section className="space-y-4">
      <Link href="/words" className="text-sm text-accent hover:underline">
        ← {tr.words.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.words.addTitle}</h1>
      <p className="text-muted">{tr.words.addIntro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <Loader />
      </Suspense>
    </section>
  );
}

async function Loader() {
  const { supabase, userId } = await requireUser();
  const settings = await loadSettings(supabase, userId);
  return <AddWordForm aiEnabled={settings.ai_enabled} />;
}
