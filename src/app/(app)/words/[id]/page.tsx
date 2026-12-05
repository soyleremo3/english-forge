import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { StatusBadge } from "@/components/words/status-badge";
import { WordEditor } from "@/components/words/word-editor";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadSettings } from "@/lib/study-days";
import { loadWordDetail } from "@/lib/word-bank-server";
import { formatIsoDate, getStudyDate } from "@/lib/time";

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  dateStyle: "medium",
  timeStyle: "short",
});
const dateOnly = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long" });

// Kelime detayı (SPEC 5.8).
export default function WordDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <section className="space-y-4">
      <Link href="/words" className="text-sm text-accent hover:underline">
        ← {tr.words.back}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <WordDetailLoader params={params} />
      </Suspense>
    </section>
  );
}

async function WordDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { supabase, userId, now }] = await Promise.all([params, requireUser()]);
  const wordId = Number.parseInt(id, 10);
  if (!Number.isSafeInteger(wordId) || wordId <= 0) notFound();
  const settings = await loadSettings(supabase, userId);
  const detail = await loadWordDetail(supabase, userId, wordId, now, settings);
  if (!detail) notFound();
  const { word, userWord, status } = detail;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold" lang="en">
            {word.lemma}
          </h1>
          <StatusBadge status={status} />
        </div>
        <p className="text-sm text-muted">
          {[word.pos ? (tr.pos[word.pos] ?? word.pos) : null, word.cefr, tr.words.sources[word.source as "ngsl"]]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-surface p-4 text-sm">
        <div>
          <dt className="text-muted">{tr.words.detail.nextReview}</dt>
          <dd className="font-medium">
            {detail.nextReview ? dateOnly.format(new Date(detail.nextReview)) : tr.words.detail.none}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{tr.words.detail.recall}</dt>
          <dd className="font-medium tabular-nums">
            {detail.recall === null ? tr.words.detail.none : `%${Math.round(detail.recall * 100)}`}
          </dd>
        </div>
        {userWord && userWord.reps > 0 && (
          <>
            <div>
              <dt className="text-muted">{tr.words.detail.reps}</dt>
              <dd className="font-medium tabular-nums">{userWord.reps}</dd>
            </div>
            <div>
              <dt className="text-muted">{tr.words.detail.lapses}</dt>
              <dd className="font-medium tabular-nums">{userWord.lapses}</dd>
            </div>
          </>
        )}
      </dl>

      <WordEditor
        wordId={word.id}
        meanings={detail.meanings}
        catalogMeanings={word.tr_meanings}
        customized={Boolean(userWord?.custom_tr?.length) && !detail.isOwnManual}
        builtinAlternatives={word.en_alternatives}
        alternatives={userWord?.accepted_answers_en ?? []}
        status={status}
        hasCard={Boolean(userWord && (userWord.reps > 0 || userWord.status !== "new" || userWord.introduced_on))}
        tooEasyOn={
          userWord?.status === "known" && userWord.known_at && (userWord.known_reason === "too_easy" || userWord.known_reason === "already_known")
            ? formatIsoDate(getStudyDate(new Date(userWord.known_at)))
            : null
        }
      />

      {(word.en_definition || word.example_en) && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-4">
          <h2 className="font-semibold">{tr.words.detail.examples}</h2>
          {word.en_definition && (
            <TappableText as="p" context="words" className="text-sm">
              {word.en_definition}
            </TappableText>
          )}
          {word.example_en && (
            <div>
              <TappableText as="p" context="words">
                {word.example_en}
              </TappableText>
              {word.example_tr && <p className="text-sm text-muted">{word.example_tr}</p>}
            </div>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">{tr.words.detail.sentences}</h2>
        {detail.sentences.length === 0 ? (
          <p className="text-sm text-muted">{tr.words.detail.noSentences}</p>
        ) : (
          <ul className="space-y-2">
            {detail.sentences.map((s) => (
              <li key={s.id} className="rounded-xl border border-border bg-surface p-3">
                <TappableText as="p" context="words">
                  {s.text}
                </TappableText>
                <p className="text-xs text-muted">{dateTime.format(new Date(s.createdAt))}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{tr.words.detail.history}</h2>
        {detail.history.length === 0 ? (
          <p className="text-sm text-muted">{tr.words.detail.noHistory}</p>
        ) : (
          <ol className="divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
            {detail.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3">
                <span className="text-muted tabular-nums">{dateTime.format(new Date(h.createdAt))}</span>
                <span className="font-medium">{tr.words.kinds[h.kind as keyof typeof tr.words.kinds] ?? h.kind}</span>
                {h.direction && <span className="text-muted">{h.direction === "tr_en" ? "TR→EN" : "EN→TR"}</span>}
                {h.answer && <span className="break-all">“{h.answer}”</span>}
                {h.result && (
                  <span
                    className={
                      h.result === "correct" ? "text-success" : h.result === "almost" ? "text-warning" : "text-danger"
                    }
                  >
                    {tr.words.results[h.result as keyof typeof tr.words.results] ?? h.result}
                  </span>
                )}
                {!h.result && h.rating !== null && (
                  <span className={h.rating === 1 ? "text-danger" : "text-success"}>
                    {tr.words.ratings[h.rating as 1 | 2 | 3 | 4] ?? h.rating}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
