import Link from "next/link";
import { Suspense } from "react";
import { SentenceBuilder } from "@/components/sentences/sentence-builder";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadSentencesState } from "@/lib/sentences-server";

// Cümle kurma (SPEC 5.7): bugünün kelimeleriyle en az N cümle.
export default function SentencesPage() {
  return (
    <section className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← {tr.sentences.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.sentences.title}</h1>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <SentencesLoader />
      </Suspense>
    </section>
  );
}

async function SentencesLoader() {
  const { supabase, userId, now } = await requireUser();
  const state = await loadSentencesState(supabase, userId, now);
  return <SentenceBuilder key={state.date} {...state} />;
}
