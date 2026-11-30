import { tr } from "@/i18n/tr";
import type { SentenceFeedback as Feedback } from "@/lib/sentences-server";
import { isUnchanged, wordDiff } from "@/lib/text/word-diff";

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
  const diff = wordDiff(text, feedback.corrected);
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
        {isUnchanged(diff) ? (
          <p className="text-muted">{t.noChange}</p>
        ) : (
          <p lang="en" className="leading-relaxed">
            {diff.map((part, i) => {
              const space = i > 0 ? " " : "";
              if (part.type === "equal") return <span key={i}>{space + part.text}</span>;
              if (part.type === "del") {
                return (
                  <span key={i}>
                    {space}
                    <del className="rounded bg-danger/15 px-0.5 text-danger line-through">
                      <span className="sr-only">{t.removed}: </span>
                      {part.text}
                    </del>
                  </span>
                );
              }
              return (
                <span key={i}>
                  {space}
                  <ins className="rounded bg-success/15 px-0.5 text-success underline">
                    <span className="sr-only">{t.added}: </span>
                    {part.text}
                  </ins>
                </span>
              );
            })}
          </p>
        )}
      </div>
      {feedback.explanation_tr && <p>{feedback.explanation_tr}</p>}
      {feedback.errors.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted">{t.errors}</p>
          <ul className="list-disc space-y-1 pl-5">
            {feedback.errors.map((e, i) => (
              <li key={i}>
                <span lang="en" className="text-danger line-through">
                  {e.original}
                </span>{" "}
                →{" "}
                <span lang="en" className="text-success">
                  {e.corrected}
                </span>
                <span className="text-muted"> · {e.rule_tr}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
