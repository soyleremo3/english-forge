import Link from "next/link";
import { Suspense } from "react";
import { JournalEditor } from "@/components/journal/journal-editor";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { listJournalEntries } from "@/lib/journal-server";
import { loadSettings } from "@/lib/study-days";
import { formatIsoDate, getStudyDate } from "@/lib/time";

const t = tr.journal;

// Günlük ve serbest yazı (SPEC 7.3): editör + geçmiş yazılar.
export default function JournalPage() {
  return (
    <section className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <JournalLoader />
      </Suspense>
    </section>
  );
}

async function JournalLoader() {
  const { supabase, userId, now } = await requireUser();
  const [settings, entries] = await Promise.all([loadSettings(supabase, userId), listJournalEntries(supabase, userId)]);
  const today = getStudyDate(now);
  return (
    <div className="space-y-6">
      <JournalEditor today={today} aiEnabled={settings.ai_enabled} journalAi={settings.journal_ai} />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.history}</h2>
        {entries.length === 0 ? (
          <p className="text-muted">{t.noHistory}</p>
        ) : (
          <ul className="space-y-2" data-testid="journal-history">
            {entries.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/journal/${e.id}`}
                  className="block rounded-xl border border-border bg-surface p-3 hover:bg-surface-hover"
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{e.title || t.untitled}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {formatIsoDate(e.entryDate)} · {t.words(e.wordCount)}
                    </span>
                  </span>
                  <span lang="en" className="mt-1 block truncate text-sm text-muted">
                    {e.excerpt}
                  </span>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${
                      e.hasFeedback ? "bg-success/15 text-success" : "bg-surface-hover text-muted"
                    }`}
                  >
                    {e.hasFeedback ? t.sentBadge : t.notSentBadge}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
