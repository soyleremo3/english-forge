import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { JournalFeedbackView } from "@/components/journal/journal-feedback";
import { RequestFeedbackButton } from "@/components/journal/request-feedback";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getJournalEntry } from "@/lib/journal-server";
import { loadSettings } from "@/lib/study-days";
import { formatIsoDate } from "@/lib/time";
import { isAiFailReason } from "@/lib/ai-fail-text";

const t = tr.journal;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ xp?: string; ai?: string; dayDone?: string }>;
};

// Tek yazı ve yapay zekâ geri bildirimi (SPEC 7.3).
export default function JournalEntryPage(props: Props) {
  return (
    <section className="space-y-4">
      <Link href="/journal" className="text-sm text-accent hover:underline">
        ← {t.backToJournal}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <EntryLoader {...props} />
      </Suspense>
    </section>
  );
}

async function EntryLoader({ params, searchParams }: Props) {
  const [{ id: raw }, query] = await Promise.all([params, searchParams]);
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const { supabase, userId } = await requireUser();
  const [entry, settings] = await Promise.all([getJournalEntry(supabase, userId, id), loadSettings(supabase, userId)]);
  if (!entry) notFound();

  const xp = Number(query.xp);
  const aiError = query.ai ? (isAiFailReason(query.ai) ? query.ai : "unavailable") : undefined;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{entry.title || t.untitled}</h1>
        <p className="text-sm text-muted tabular-nums">
          {formatIsoDate(entry.entryDate)} · {t.words(entry.wordCount)}
        </p>
      </header>

      {query.xp !== undefined && Number.isFinite(xp) && (
        <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
          {t.savedXp(xp)}
          {query.dayDone === "1" && (
            <>
              {" "}
              <Link href="/?celebrate=1" className="font-medium underline">
                {tr.celebration.title}
              </Link>
            </>
          )}
        </p>
      )}

      <TappableText as="article" context="journal" className="whitespace-pre-wrap rounded-2xl border border-border bg-surface p-4 leading-relaxed">
        {entry.body}
      </TappableText>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">{t.feedback.title}</h2>
        {entry.feedback ? (
          <JournalFeedbackView text={entry.body} feedback={entry.feedback} />
        ) : settings.ai_enabled ? (
          <>
            <p className="text-sm text-muted">{t.requestHint}</p>
            <RequestFeedbackButton id={entry.id} initialError={aiError} />
          </>
        ) : (
          <p className="text-sm text-muted">{t.aiOff}</p>
        )}
      </section>
    </div>
  );
}
