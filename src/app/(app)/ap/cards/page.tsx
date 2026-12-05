import Link from "next/link";
import { Suspense } from "react";
import verification from "../../../../../data/ap/csa/verification.json";
import { ApCardReview, type CardOutput, type ReviewCard } from "@/components/ap/ap-card-review";
import { tr } from "@/i18n/tr";
import { loadCardQueue } from "@/lib/ap/ap-server";
import type { ApCard } from "@/lib/ap/content";
import { requireUser } from "@/lib/auth/current-user";

const t = tr.ap.cards;
const records = verification.items as Record<string, { stdout?: string } | undefined>;

/** Kartın doğrulanmış çalışma sonucu (verification.json): çıktı, istisna ya da derleme hatası. */
function outputOf(card: ApCard): CardOutput {
  const v = card.verification;
  if (v.kind !== "java") return null;
  if (v.expect === "compile_error") return { kind: "compile" };
  if (typeof v.expect === "object" && "exception" in v.expect) return { kind: "exception", name: v.expect.exception };
  const stdout = records[card.id]?.stdout;
  return stdout !== undefined ? { kind: "stdout", text: stdout } : null;
}

// AP kavram kartları (docs/AP_SPEC.md 4).
async function ApCardsPageContent() {
  const { supabase, userId, now } = await requireUser();
  const { queue } = await loadCardQueue(supabase, userId, now);
  const cards: ReviewCard[] = queue.map(({ card, isNew }) => ({
    id: card.id,
    unit: card.unit,
    topic: card.topic,
    front: card.front,
    back_tr: card.back_tr,
    code: card.code,
    isNew,
    output: outputOf(card),
  }));
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <Link href="/ap" className="text-sm text-accent">
          ← {tr.ap.back}
        </Link>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-sm text-muted">{t.intro}</p>
      </div>
      <ApCardReview cards={cards} />
    </section>
  );
}

// Kullanıcıya özel veri Suspense içinde okunur (Cache Components; Bugün sayfasındaki desen).
export default function ApCardsPage() {
  return (
    <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
      <ApCardsPageContent />
    </Suspense>
  );
}
