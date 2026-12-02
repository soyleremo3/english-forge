import Link from "next/link";
import { Suspense } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { categoryCounts, parseCategoryFilter } from "@/lib/error-log";
import { loadErrorLog } from "@/lib/error-log-server";

const t = tr.errors;

type Props = { searchParams: Promise<{ category?: string | string[] }> };

// Hata defteri (SPEC 7.4): kategori filtresi, görülme sayısı, en sık hatalar üstte.
export default function ErrorsPage(props: Props) {
  return (
    <section className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <ErrorsLoader {...props} />
      </Suspense>
    </section>
  );
}

const chip = (active: boolean) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${
    active ? "border-accent bg-accent text-white" : "border-border bg-surface hover:bg-surface-hover"
  }`;

async function ErrorsLoader({ searchParams }: Props) {
  const category = parseCategoryFilter((await searchParams).category);
  const { supabase, userId } = await requireUser();
  const entries = await loadErrorLog(supabase, userId);
  if (entries.length === 0) return <p className="rounded-2xl border border-border bg-surface p-4 text-muted">{t.empty}</p>;

  const counts = categoryCounts(entries);
  const shown = category ? entries.filter((e) => e.category === category) : entries;

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-accent/30 bg-accent-soft p-4">
        <Link
          href="/errors/practice"
          className="flex min-h-12 items-center justify-center rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90"
        >
          {t.practice}
        </Link>
        <p className="text-sm text-muted">{t.practiceHint}</p>
      </div>

      <nav aria-label={t.filterLabel}>
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link href="/errors" className={chip(category === null)} aria-current={category === null ? "page" : undefined}>
              {t.all} <span className="tabular-nums opacity-80">{entries.length}</span>
            </Link>
          </li>
          {counts.map((c) => (
            <li key={c.category}>
              <Link
                href={`/errors?category=${encodeURIComponent(c.category)}`}
                className={chip(category === c.category)}
                aria-current={category === c.category ? "page" : undefined}
              >
                {tr.errorCategories[c.category]} <span className="tabular-nums opacity-80">{c.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {shown.length === 0 ? (
        <p className="text-muted">{t.emptyFiltered}</p>
      ) : (
        <ul className="space-y-2" data-testid="error-list">
          {shown.map((e) => (
            <li key={e.id} className="space-y-1 rounded-xl border border-border bg-surface p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p>
                  <TappableText context="errors" className="text-danger line-through">
                    {e.original}
                  </TappableText>{" "}
                  →{" "}
                  <TappableText context="errors" className="font-medium text-success">
                    {e.corrected}
                  </TappableText>
                </p>
                <span
                  className="shrink-0 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-warning tabular-nums"
                  data-testid="times-seen"
                >
                  {t.seen(e.timesSeen)}
                </span>
              </div>
              {e.ruleTr && <p className="text-sm">{e.ruleTr}</p>}
              {e.example && (
                <p className="text-sm text-muted">
                  {t.example}: <TappableText context="errors">{e.example}</TappableText>
                </p>
              )}
              <p className="text-xs text-muted">
                {tr.errorCategories[e.category]} · {t.sources[e.source]}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
