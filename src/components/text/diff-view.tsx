import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import type { DeckSource, DictionaryContext } from "@/lib/reading/deck-note";
import { isUnchanged, wordDiff } from "@/lib/text/word-diff";

/**
 * Kelime düzeyinde fark görünümü (SPEC 7.2, 7.3): silinen kırmızı ve üstü çizili, eklenen yeşil ve altı çizili.
 * Ekran okuyucu için "silinen/eklenen" etiketi. Cümle kontrolü, günlük yazı ve hata alıştırması ortak kullanır.
 * Dokununca anlam (SPEC 5.10): cümleye silinen kelimeler ve etiketler girmez (data-tap-skip).
 */
export function DiffView({
  before,
  after,
  className,
  context,
  source,
}: {
  before: string;
  after: string;
  className?: string;
  context: DictionaryContext;
  source?: DeckSource;
}) {
  const diff = wordDiff(before, after);
  if (isUnchanged(diff)) return <p className="text-muted">{tr.diff.noChange}</p>;
  return (
    <TappableText
      as="p"
      context={context}
      source={source}
      className={`leading-relaxed whitespace-pre-wrap ${className ?? ""}`}
      data-testid="diff-view"
    >
      {diff.map((part, i) => {
        const space = i > 0 ? " " : "";
        if (part.type === "equal") return <span key={i}>{space + part.text}</span>;
        if (part.type === "del") {
          return (
            <span key={i}>
              {space}
              <del data-tap-skip className="rounded bg-danger/15 px-0.5 text-danger line-through">
                <span data-tap-skip className="sr-only">{tr.diff.removed}: </span>
                {part.text}
              </del>
            </span>
          );
        }
        return (
          <span key={i}>
            {space}
            <ins className="rounded bg-success/15 px-0.5 text-success underline">
              <span data-tap-skip className="sr-only">
                {tr.diff.added}:{" "}
              </span>
              {part.text}
            </ins>
          </span>
        );
      })}
    </TappableText>
  );
}

/** Hata listesi: orijinal (kırmızı, üstü çizili) → düzeltilmiş (yeşil) · Türkçe kural. */
export function ErrorList({
  errors,
  context,
  source,
}: {
  errors: readonly { original: string; corrected: string; rule_tr: string; category?: string }[];
  context: DictionaryContext;
  source?: DeckSource;
}) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {errors.map((e, i) => (
        <li key={i}>
          <TappableText context={context} source={source} className="text-danger line-through" data-tap-sentence>
            {e.original}
          </TappableText>{" "}
          →{" "}
          <TappableText context={context} source={source} className="text-success" data-tap-sentence>
            {e.corrected}
          </TappableText>
          <span lang="tr" className="text-muted">
            {" "}
            · {e.rule_tr}
          </span>
        </li>
      ))}
    </ul>
  );
}
