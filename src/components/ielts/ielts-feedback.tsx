import { TappableText } from "@/components/dictionary/tappable-text";
import { DiffView, ErrorList } from "@/components/text/diff-view";
import { tr } from "@/i18n/tr";
import { formatBand, WRITING_CRITERIA } from "@/lib/ielts/band";
import type { IeltsFeedback } from "@/lib/ielts/feedback";
import type { WritingKind } from "@/lib/ielts/tasks";

const t = tr.ielts.attempt;

export function UnofficialBadge() {
  return (
    <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning">{tr.ielts.unofficial}</span>
  );
}

/**
 * IELTS Writing geri bildirimi (SPEC 9.1): tahmini görev bandı (kodla hesaplanır), dört kriter (band, gerekçe, öneri),
 * yalnızca bir paragrafın geliştirilmiş hali (fark görünümü) ve en önemli hatalar. Her bandın yanında "resmi değildir".
 */
export function IeltsFeedbackView({ kind, feedback }: { kind: WritingKind; feedback: IeltsFeedback }) {
  if (feedback.inappropriate) {
    return (
      <p className="rounded-xl bg-warning/10 p-3 text-sm" role="note">
        {feedback.comment_tr || t.inappropriate}
      </p>
    );
  }
  const names: Record<(typeof WRITING_CRITERIA)[number], string> = {
    task: kind === "writing_task1" ? t.criteria.task1 : t.criteria.task2,
    coherence: t.criteria.coherence,
    lexical: t.criteria.lexical,
    grammar: t.criteria.grammar,
  };
  return (
    <div className="space-y-5" data-testid="ielts-feedback">
      <section className="space-y-1 rounded-xl border border-border p-3" data-testid="ielts-band">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">{t.band}</h3>
          <UnofficialBadge />
        </div>
        <p className="text-3xl font-semibold tabular-nums">{formatBand(feedback.band)}</p>
        <p className="text-xs text-muted">{t.bandRule}</p>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2">
        {WRITING_CRITERIA.map((k) => (
          <li key={k} className="space-y-1 rounded-xl border border-border p-3" data-testid={`criterion-${k}`}>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">{names[k]}</h3>
              <span className="font-semibold tabular-nums">{formatBand(feedback.criteria[k].band)}</span>
            </div>
            <p className="text-sm">{feedback.criteria[k].reason_tr}</p>
            <p className="text-sm">
              <span className="font-medium text-accent">{t.tip}: </span>
              {feedback.criteria[k].tip_tr}
            </p>
          </li>
        ))}
      </ul>

      {feedback.comment_tr && (
        <section className="space-y-1">
          <h3 className="text-sm font-semibold text-muted">{t.comment}</h3>
          <p>{feedback.comment_tr}</p>
        </section>
      )}

      {feedback.paragraph && (
        <section className="space-y-1" data-testid="ielts-paragraph">
          <h3 className="text-sm font-semibold text-muted">{t.paragraph(feedback.paragraph.index + 1)}</h3>
          <TappableText as="div" context="ielts" className="rounded-xl bg-surface-hover p-3">
            <DiffView context="ielts" before={feedback.paragraph.original} after={feedback.paragraph.improved} />
          </TappableText>
          {feedback.paragraph.why_tr && <p className="text-sm">{feedback.paragraph.why_tr}</p>}
          <p className="text-xs text-muted">{t.paragraphNote}</p>
        </section>
      )}

      <section className="space-y-1">
        <h3 className="text-sm font-semibold text-muted">{t.errors}</h3>
        {feedback.errors.length > 0 ? (
          <>
            <ErrorList context="ielts" errors={feedback.errors} />
            <p className="text-xs text-muted">{t.savedToLog}</p>
          </>
        ) : (
          <p className="text-success">{t.noErrors}</p>
        )}
      </section>
    </div>
  );
}
