import type { SentenceFeedback as Feedback } from "@/lib/sentences-server";
import { DiffView, ErrorList } from "@/components/text/diff-view";
import { tr } from "@/i18n/tr";

const t = tr.sentences.feedback;

function Badge({ good, children }: { good: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${good ? "bg-success/15 text-success" : "bg-danger/15 text-danger"}`}
    >
      {good ? "✓" : "✗"} {children}
    </span>
  );
}

/**
 * Yapay zekâ geri bildirimi (SPEC 7.2): puan, kelime/dilbilgisi/doğallık, düzeltilmiş hali fark görünümüyle
 * (silinen kırmızı ve üstü çizili, eklenen yeşil ve altı çizili; ekran okuyucu için "silinen/eklenen" etiketi),
 * Türkçe açıklama ve hatalar.
 */
export function SentenceFeedback({ text, feedback }: { text: string; feedback: Feedback }) {
  if (feedback.inappropriate) {
    return (
      <p className="mt-2 rounded-lg bg-warning/10 p-2 text-sm" role="note">
        {t.inappropriate}
      </p>
    );
  }
  return (
    <div className="mt-3 space-y-2 text-sm" data-testid="sentence-feedback">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`font-semibold ${feedback.ok ? "text-success" : "text-danger"}`}>
          {feedback.ok ? `✓ ${t.ok}` : t.notOk}
        </span>
        <span className="tabular-nums text-muted">{t.score(feedback.score)}</span>
        {feedback.ok && <span className="text-success">{t.bonus}</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge good={feedback.word_used_correctly}>{feedback.word_used_correctly ? t.wordOk : t.wordBad}</Badge>
        <Badge good={feedback.grammar_ok}>{feedback.grammar_ok ? t.grammarOk : t.grammarBad}</Badge>
        <Badge good={feedback.natural}>{feedback.natural ? t.natural : t.unnatural}</Badge>
      </div>
      <div>
        <p className="text-xs font-medium text-muted">{t.corrected}</p>
        <DiffView context="sentences" before={text} after={feedback.corrected} />
      </div>
      {feedback.explanation_tr && <p>{feedback.explanation_tr}</p>}
      {feedback.errors.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted">{t.errors}</p>
          <ErrorList context="sentences" errors={feedback.errors} />
        </div>
      )}
    </div>
  );
}
