import Link from "next/link";
import { Suspense } from "react";
import { ApPractice } from "@/components/ap/ap-practice";
import { tr } from "@/i18n/tr";
import { loadMistakes } from "@/lib/ap/ap-server";
import { loadApContent } from "@/lib/ap/content";
import { requireUser } from "@/lib/auth/current-user";

const t = tr.ap.practice;

function parseUnit(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
}

// AP pratik (docs/AP_SPEC.md 5). ?mode=mistakes&unit=N: yalnızca yanlışlardan oturum.
async function ApPracticePageContent({ searchParams }: { searchParams: Promise<{ mode?: string; unit?: string }> }) {
  const [{ mode: rawMode, unit: rawUnit }, { supabase, userId }] = await Promise.all([searchParams, requireUser()]);
  const mode = rawMode === "mistakes" ? "mistakes" : "practice";
  const unit = parseUnit(rawUnit);
  const { course } = loadApContent();
  const mistakesCount = mode === "mistakes" ? (await loadMistakes(supabase, userId, unit)).items.length : 0;
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <Link href="/ap" className="text-sm text-accent">
          ← {tr.ap.back}
        </Link>
        <h1 className="text-2xl font-semibold">{mode === "mistakes" ? tr.ap.mistakes.title : t.title}</h1>
      </div>
      <ApPractice
        units={course.units.map((u) => ({ id: u.id, title: u.title }))}
        topics={course.topics.map((tp) => ({ id: tp.id, unit: tp.unit, title: tp.title }))}
        mode={mode}
        initialUnit={unit}
        mistakesCount={mistakesCount}
      />
    </section>
  );
}

// Kullanıcıya özel veri Suspense içinde okunur (Cache Components; Bugün sayfasındaki desen).
export default function ApPracticePage({ searchParams }: { searchParams: Promise<{ mode?: string; unit?: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
      <ApPracticePageContent searchParams={searchParams} />
    </Suspense>
  );
}
