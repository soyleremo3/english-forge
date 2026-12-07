import Link from "next/link";
import { Suspense } from "react";
import { DeGroupStudy } from "@/components/de/group-study";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { ensureGermanPlan, loadDeGroup } from "@/lib/de/de-server";
import { nextGroupIndex } from "@/lib/study/new-words-plan";

const t = tr.german;

type Search = Promise<{ g?: string; extra?: string }>;

// Almanca yeni kelimeler (DE_SPEC 5): ?g=N grup, ?extra=1 "Biraz daha çalış" grubu.
async function LearnContent({ searchParams }: { searchParams: Search }) {
  const [{ g, extra: rawExtra }, { supabase, userId, now }] = await Promise.all([searchParams, requireUser()]);
  const extra = rawExtra === "1";
  const day = await ensureGermanPlan(supabase, userId, now);
  const plan = extra ? day.progress.extraPlan : day.plan;
  const parsed = Number(g);
  const groupIndex = Number.isInteger(parsed) && parsed >= 0 ? parsed : plan ? (nextGroupIndex(plan) ?? 0) : 0;
  const group = await loadDeGroup(supabase, userId, now, groupIndex, extra);

  if (!group || group.completed) {
    return (
      <div className="space-y-3">
        <p>{group?.completed ? t.learn.completed : t.learn.notFound}</p>
        <Link href="/german" className="text-accent">
          ← {t.backHome}
        </Link>
      </div>
    );
  }
  const next = groupIndex + 1 < group.groupCount ? `/german/learn?g=${groupIndex + 1}${extra ? "&extra=1" : ""}` : null;
  return (
    <DeGroupStudy
      key={`${group.date}:${extra}:${groupIndex}`}
      words={group.words}
      groupIndex={groupIndex}
      groupCount={group.groupCount}
      extra={extra}
      requireArticle={group.settings.de_require_article}
      shuffle={group.settings.shuffle_rounds}
      nextHref={next}
    />
  );
}

export default function GermanLearnPage({ searchParams }: { searchParams: Search }) {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent">
        ← {t.backHome}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.study.loading}</p>}>
        <LearnContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
