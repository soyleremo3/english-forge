import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { ArticleWord } from "@/components/de/article-word";
import { PlacementEntry } from "@/components/placement/placement-entry";
import { StatusBadge } from "@/components/words/status-badge";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadDeGrammarByIds } from "@/lib/de/de-server";
import { parseStudyLang, type StudyLang } from "@/lib/lang";
import {
  BANK_ADDED,
  BANK_CEFR,
  BANK_SORTS,
  BANK_SOURCES,
  BANK_STATUSES,
  type BankQuery,
  bankQueryToParams,
  parseBankQuery,
} from "@/lib/word-bank";
import { type BankRow, searchBank } from "@/lib/word-bank-server";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Kelime bankası (SPEC 5.8): arama, filtre, sıralama, sayfalama, dışa aktarma.
export default function WordsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{tr.words.title}</h1>
        <Link
          href="/words/new"
          className="min-h-11 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
        >
          + {tr.words.add}
        </Link>
      </div>
      <Suspense fallback={null}>
        <PlacementEntry />
      </Suspense>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <WordsLoader searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function WordsLoader({ searchParams }: { searchParams: SearchParams }) {
  const [params, { supabase, now }] = await Promise.all([searchParams, requireUser()]);
  const query = parseBankQuery(params);
  // EN | DE seçici (DE_SPEC 14): dil filtre sorgusunun dışında, ayrı parametre; varsayılan İngilizce.
  const lang = parseStudyLang(Array.isArray(params.lang) ? params.lang[0] : params.lang);
  const { rows, total, pages } = await searchBank(supabase, query, now, lang);
  const deGrammar = lang === "de" ? await loadDeGrammarByIds(supabase, rows.map((r) => r.id)) : new Map();
  const exportParams = bankQueryToParams(query, { page: 1, view: "list" });

  return (
    <div className="space-y-4">
      <LangTabs lang={lang} />
      {lang === "de" && <p className="text-sm text-muted">{tr.words.deNote}</p>}
      <Filters query={query} lang={lang} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted tabular-nums" aria-live="polite">
          {tr.words.total(total)}
        </p>
        <div className={lang === "de" ? "hidden" : "flex gap-2"}>
          <a
            href={`/words/export?${withFormat(exportParams, "csv")}`}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-surface-hover"
            download
          >
            {tr.words.exportCsv}
          </a>
          <a
            href={`/words/export?${withFormat(exportParams, "tsv")}`}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-surface-hover"
            download
          >
            {tr.words.exportTsv}
          </a>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl bg-surface-hover p-4">{tr.words.empty}</p>
      ) : lang === "de" ? (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface" data-testid="words-de-list">
          {rows.map((r) => {
            const g = deGrammar.get(r.id);
            const plural = g?.pos === "noun" && g.plural?.length ? `die ${g.plural[0]}` : null;
            return (
              <li key={r.id} className="flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1">
                  {g ? (
                    <ArticleWord word={g} className="font-semibold" />
                  ) : (
                    <span className="font-semibold" lang="de">
                      {r.lemma}
                    </span>
                  )}
                  {plural && (
                    <span className="ml-2 text-xs text-muted" lang="de">
                      {plural}
                    </span>
                  )}
                  {r.pos && <span className="ml-2 text-xs text-muted">{tr.pos[r.pos] ?? r.pos}</span>}
                  <span className="block truncate text-sm text-muted">{r.meanings.join(", ")}</span>
                </span>
                {r.cefr && <span className="hidden text-xs text-muted sm:inline">{tr.german.card.estimated(r.cefr)}</span>}
                <StatusBadge status={r.status} />
              </li>
            );
          })}
        </ul>
      ) : query.view === "cards" ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/words/${r.id}`}
                className="block h-full rounded-2xl border border-border bg-surface p-4 hover:bg-surface-hover"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-lg font-semibold" lang="en">
                    {r.lemma}
                  </span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm text-muted">{r.meanings.join(", ")}</p>
                {r.example_en && (
                  <p className="mt-2 text-sm" lang="en">
                    {r.example_en}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.id}>
              <WordRowLink row={r} />
            </li>
          ))}
        </ul>
      )}

      <Pagination query={query} pages={pages} lang={lang} />
    </div>
  );
}

function LangTabs({ lang }: { lang: StudyLang }) {
  const tab = (value: StudyLang, href: string, label: string) => (
    <Link
      href={href}
      aria-current={lang === value ? "page" : undefined}
      className={`min-h-11 flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-medium ${
        lang === value ? "bg-accent text-white" : "border border-border bg-surface hover:bg-surface-hover"
      }`}
      data-testid={`words-lang-${value}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label={tr.words.langLabel} className="flex gap-2">
      {tab("en", "/words", tr.words.langEn)}
      {tab("de", "/words?lang=de", tr.words.langDe)}
    </nav>
  );
}

function withFormat(params: URLSearchParams, format: "csv" | "tsv"): string {
  const p = new URLSearchParams(params);
  p.set("format", format);
  return p.toString();
}

function WordRowLink({ row }: { row: BankRow }) {
  return (
    <Link href={`/words/${row.id}`} className="flex items-center gap-3 p-3 hover:bg-surface-hover">
      <span className="min-w-0 flex-1">
        <span className="font-semibold" lang="en">
          {row.lemma}
        </span>
        {row.pos && <span className="ml-2 text-xs text-muted">{tr.pos[row.pos] ?? row.pos}</span>}
        <span className="block truncate text-sm text-muted">{row.meanings.join(", ")}</span>
      </span>
      {row.cefr && <span className="hidden text-xs text-muted sm:inline">{row.cefr}</span>}
      <StatusBadge status={row.status} />
    </Link>
  );
}

const selectClass = "min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";

function Filters({ query, lang }: { query: BankQuery; lang: StudyLang }) {
  return (
    <form method="get" action="/words" className="space-y-3 rounded-2xl border border-border bg-surface p-4" role="search">
      {lang === "de" && <input type="hidden" name="lang" value="de" />}
      <div className="flex gap-2">
        <label htmlFor="words-q" className="sr-only">
          {tr.words.search}
        </label>
        <input
          id="words-q"
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder={lang === "de" ? tr.words.searchPlaceholderDe : tr.words.searchPlaceholder}
          maxLength={100}
          className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-base"
        />
        <button type="submit" className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90">
          {tr.words.searchButton}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <FilterSelect name="status" label={tr.words.filters.status} value={query.status}>
          <option value="">{tr.words.filters.all}</option>
          {BANK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {tr.words.status[s]}
            </option>
          ))}
        </FilterSelect>
        {lang === "en" && (
          <FilterSelect name="source" label={tr.words.filters.source} value={query.source}>
            <option value="">{tr.words.filters.all}</option>
            {BANK_SOURCES.map((s) => (
              <option key={s} value={s}>
                {tr.words.sources[s]}
              </option>
            ))}
          </FilterSelect>
        )}
        <FilterSelect name="cefr" label={tr.words.filters.cefr} value={query.cefr}>
          <option value="">{tr.words.filters.all}</option>
          {BANK_CEFR.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="added" label={tr.words.filters.added} value={query.added}>
          {BANK_ADDED.map((a) => (
            <option key={a} value={a}>
              {tr.words.added[a]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="sort" label={tr.words.filters.sort} value={query.sort}>
          {BANK_SORTS.map((s) => (
            <option key={s} value={s}>
              {tr.words.sorts[s]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="view" label={tr.words.filters.view} value={query.view}>
          <option value="list">{tr.words.views.list}</option>
          <option value="cards">{tr.words.views.cards}</option>
        </FilterSelect>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-hover"
        >
          {tr.words.apply}
        </button>
        <Link href={lang === "de" ? "/words?lang=de" : "/words"} className="min-h-11 rounded-xl px-4 py-2.5 text-sm text-accent hover:underline">
          {tr.words.clear}
        </Link>
      </div>
    </form>
  );
}

function FilterSelect({
  name,
  label,
  value,
  children,
}: {
  name: string;
  label: string;
  value: string | undefined;
  children: ReactNode;
}) {
  const id = `filter-${name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-muted">
        {label}
      </label>
      <select id={id} name={name} defaultValue={value ?? ""} className={selectClass}>
        {children}
      </select>
    </div>
  );
}

function Pagination({ query, pages, lang }: { query: BankQuery; pages: number; lang: StudyLang }) {
  if (pages <= 1) return null;
  const link = (page: number) => {
    const params = bankQueryToParams(query, { page });
    if (lang === "de") params.set("lang", "de");
    return `/words?${params.toString()}`;
  };
  return (
    <nav aria-label={tr.words.pagination} className="flex items-center justify-between gap-2">
      {query.page > 1 ? (
        <Link href={link(query.page - 1)} className="min-h-11 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm">
          ← {tr.words.prev}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted tabular-nums">{tr.words.pageOf(query.page, pages)}</span>
      {query.page < pages ? (
        <Link href={link(query.page + 1)} className="min-h-11 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm">
          {tr.words.next} →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
