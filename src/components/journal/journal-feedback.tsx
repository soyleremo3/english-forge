import { TappableText } from "@/components/dictionary/tappable-text";
import { DiffView, ErrorList } from "@/components/text/diff-view";
import { tr } from "@/i18n/tr";
import type { JournalBand, JournalFeedback } from "@/lib/prompts/journal-feedback";

const t = tr.journal.feedback;

const CRITERIA = ["task_response", "coherence_cohesion", "lexical_resource", "grammar"] as const satisfies readonly (keyof JournalBand)[];

const band = (n: number) => n.toFixed(1).replace(".", ",");

/**
 * Günlük yazı geri bildirimi (SPEC 7.3): öğretmen notu, düzeltilmiş metin fark görünümüyle, en önemli hatalar,
 * daha iyi kelimeler ve (150+ kelimede) dört kritere göre TAHMİNİ IELTS bandı, "resmi değildir" etiketiyle.
 */
export function JournalFeedbackView({ text, feedback }: { text: string; feedback: JournalFeedback }) {
  if (feedback.inappropriate) {
    return (
      <p className="rounded-xl bg-warning/10 p-3 text-sm" role="note">
        {feedback.comment_tr || t.inappropriate}
      </p>
    );
  }
  return (
    <div className="space-y-5" data-testid="journal-feedback">
      {feedback.comment_tr && (
        <section className="space-y-1">
          <h3 className="text-sm font-semibold text-muted">{t.comment}</h3>
          <p>{feedback.comment_tr}</p>
        </section>
      )}

      <section className="space-y-1">
        <h3 className="text-sm font-semibold text-muted">{t.corrected}</h3>
        <div className="rounded-xl bg-surface-hover p-3">
          <DiffView context="journal" before={text} after={feedback.corrected} />
        </div>
      </section>

      <section className="space-y-1">
        <h3 className="text-sm font-semibold text-muted">{t.errors}</h3>
        {feedback.errors.length > 0 ? (
          <>
            <ErrorList context="journal" errors={feedback.errors} />
            <p className="text-xs text-muted">{t.savedToLog}</p>
          </>
        ) : (
          <p className="text-success">{t.noErrors}</p>
        )}
      </section>

      {feedback.better_words.length > 0 && (
        <section className="space-y-1">
          <h3 className="text-sm font-semibold text-muted">{t.betterWords}</h3>
          <ul className="space-y-1" data-testid="better-words">
            {feedback.better_words.map((w, i) => (
              <li key={i}>
                <TappableText context="journal">{w.original}</TappableText> →{" "}
                <TappableText context="journal" className="font-semibold text-accent">
                  {w.suggestion}
                </TappableText>
                <span className="text-muted"> · {w.why_tr}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {feedback.band && (
        <section className="space-y-2 rounded-xl border border-border p-3" data-testid="journal-band">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">{t.band}</h3>
            <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning">{t.unofficial}</span>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            {CRITERIA.map((c) => (
              <div key={c} className="contents">
                <dt>{t.criteria[c]}</dt>
                <dd className="text-right font-medium tabular-nums">{band(feedback.band?.[c] ?? 0)}</dd>
              </div>
            ))}
            <dt className="font-semibold">{t.criteria.overall}</dt>
            <dd className="text-right font-semibold tabular-nums">{band(feedback.band.overall)}</dd>
          </dl>
          {feedback.band.note_tr && <p className="text-sm text-muted">{feedback.band.note_tr}</p>}
        </section>
      )}
    </div>
  );
}
