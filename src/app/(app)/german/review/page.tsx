import Link from "next/link";
import { Suspense } from "react";
import { DeReview } from "@/components/de/review";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadDeReviewQueue } from "@/lib/de/de-server";

// Almanca tekrar (DE_SPEC 5): vadesi gelen kartlar, de_review_cap sınırıyla.
async function ReviewContent() {
  const { supabase, userId, now } = await requireUser();
  const q = await loadDeReviewQueue(supabase, userId, now);
  return (
    <DeReview
      key={q.date}
      cards={q.cards}
      todayCards={q.todayCards}
      relearnIds={q.relearnIds}
      typedIds={q.typedIds}
      overflow={q.overflow}
      cap={q.settings.de_review_cap}
      fourButtons={q.settings.review_buttons === "four"}
      requireArticle={q.settings.de_require_article}
    />
  );
}

export default function GermanReviewPage() {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent">
        ← {tr.german.backHome}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.review.loading}</p>}>
        <ReviewContent />
      </Suspense>
    </section>
  );
}
