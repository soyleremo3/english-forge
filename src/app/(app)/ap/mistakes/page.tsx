import Link from "next/link";
import { Suspense } from "react";
import { CodeBlock } from "@/components/ap/code-block";
import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import { loadMistakes } from "@/lib/ap/ap-server";
import { requireUser } from "@/lib/auth/current-user";

const t = tr.ap.mistakes;

function parseUnit(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
}

// Yanlışlarım (docs/AP_SPEC.md 5): son cevabı yanlış olan sorular, ünite filtresi, yalnızca yanlışlardan pratik.
async function ApMistakesPageContent({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const [{ unit: rawUnit }, { supabase, userId }] = await Promise.all([searchParams, requireUser()]);
  const unit = parseUnit(rawUnit);
  const { items, byUnit } = await loadMistakes(supabase, userId, unit);
  const total = Object.values(byUnit).reduce((s, n) => s + n, 0);
  const tab = (u: number | null, label: string, n: number) => {
    const active = u === unit;
    return (
      <Link
        key={label}
        href={u === null ? "/ap/mistakes" : `/ap/mistakes?unit=${u}`}
        aria-current={active ? "page" : undefined}
        className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm ${active ? "border-accent bg-accent-soft font-medium" : "border-border"}`}
      >
        {label} · {n}
      </Link>
    );
  };

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <Link href="/ap" className="text-sm text-accent">
          ← {tr.ap.back}
        </Link>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-sm text-muted">{t.intro}</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label={tr.ap.practice.unit} data-testid="ap-mistakes-tabs">
        {tab(null, t.all, total)}
        {[1, 2, 3, 4].map((u) => tab(u, t.unitTab(u), byUnit[u] ?? 0))}
      </nav>
      {items.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <p data-testid="ap-mistakes-empty">{t.empty}</p>
          <Link href="/ap/practice" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4">
            {t.toPractice}
          </Link>
        </div>
      ) : (
        <>
          <Link
            href={`/ap/practice?mode=mistakes${unit ? `&unit=${unit}` : ""}`}
            data-testid="ap-mistakes-start"
            className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white"
          >
            {t.start(items.length)}
          </Link>
          <ul className="space-y-3" data-testid="ap-mistakes-list">
            {items.map((m) => (
              <li key={m.questionId} className="min-w-0 space-y-2 rounded-xl border border-border bg-surface p-4">
                <p className="text-xs text-muted">
                  {m.question.topic} · {t.wrongTimes(m.wrongCount)}
                </p>
                {/* Soru yeniden sorulacağı için sözlük kapalı (SPEC 5.10). */}
                <TappableText as="p" context="ap" disabled className="font-medium">
                  {m.question.stem}
                </TappableText>
                {m.question.code && <CodeBlock lines={m.question.code} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// Kullanıcıya özel veri Suspense içinde okunur (Cache Components; Bugün sayfasındaki desen).
export default function ApMistakesPage({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
      <ApMistakesPageContent searchParams={searchParams} />
    </Suspense>
  );
}
