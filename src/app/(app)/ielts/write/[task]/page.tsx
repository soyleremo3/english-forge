import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IeltsWriter } from "@/components/ielts/ielts-writer";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { slugToKind, type WritingKind } from "@/lib/ielts/tasks";
import { loadSettings } from "@/lib/study-days";

type Props = { params: Promise<{ task: string }> };

// IELTS Writing yazma ekranı (SPEC 9.1): /ielts/write/task1 ve /ielts/write/task2.
export default function IeltsWritePage({ params }: Props) {
  return (
    <section className="space-y-4">
      <Link href="/ielts" className="text-sm text-accent hover:underline">
        ← {tr.ielts.write.back}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <WriterLoader params={params} />
      </Suspense>
    </section>
  );
}

async function WriterLoader({ params }: Props) {
  const { task } = await params;
  const kind: WritingKind | null = slugToKind(task);
  if (!kind) notFound();
  const { supabase, userId } = await requireUser();
  const settings = await loadSettings(supabase, userId);
  return (
    <>
      <h1 className="text-2xl font-semibold">{tr.ielts.kinds[kind]}</h1>
      <IeltsWriter kind={kind} aiEnabled={settings.ai_enabled} />
    </>
  );
}
