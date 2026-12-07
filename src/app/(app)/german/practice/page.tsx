import Link from "next/link";
import { Suspense } from "react";
import { DePractice } from "@/components/de/practice";
import { tr } from "@/i18n/tr";
import type { DePracticeKind } from "@/lib/de/de-server";

const t = tr.german;
const KINDS: readonly DePracticeKind[] = ["article", "plural", "conjugation", "review"];

type Search = Promise<{ kind?: string }>;

// Almanca alıştırmaları (DE_SPEC 6): ?kind=article|plural|conjugation|review.
async function PracticeContent({ searchParams }: { searchParams: Search }) {
  const { kind: raw } = await searchParams;
  const kind = KINDS.find((k) => k === raw) ?? "article";
  return (
    <>
      <h1 className="text-2xl font-semibold">{t.practice.title(t.kinds[kind].title)}</h1>
      <DePractice key={kind} kind={kind} />
    </>
  );
}

export default function GermanPracticePage({ searchParams }: { searchParams: Search }) {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent">
        ← {t.backHome}
      </Link>
      <Suspense fallback={<p className="text-muted">{t.practice.loading}</p>}>
        <PracticeContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
