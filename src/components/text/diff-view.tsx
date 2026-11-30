import { tr } from "@/i18n/tr";
import { isUnchanged, wordDiff } from "@/lib/text/word-diff";

/**
 * Kelime düzeyinde fark görünümü (SPEC 7.2, 7.3): silinen kırmızı ve üstü çizili, eklenen yeşil ve altı çizili.
 * Ekran okuyucu için "silinen/eklenen" etiketi. Cümle kontrolü, günlük yazı ve hata alıştırması ortak kullanır.
 */
export function DiffView({ before, after, className }: { before: string; after: string; className?: string }) {
  const diff = wordDiff(before, after);
  if (isUnchanged(diff)) return <p className="text-muted">{tr.diff.noChange}</p>;
  return (
    <p lang="en" className={`leading-relaxed whitespace-pre-wrap ${className ?? ""}`} data-testid="diff-view">
      {diff.map((part, i) => {
        const space = i > 0 ? " " : "";
        if (part.type === "equal") return <span key={i}>{space + part.text}</span>;
        if (part.type === "del") {
          return (
            <span key={i}>
              {space}
              <del className="rounded bg-danger/15 px-0.5 text-danger line-through">
                <span className="sr-only">{tr.diff.removed}: </span>
                {part.text}
              </del>
            </span>
          );
        }
        return (
          <span key={i}>
            {space}
            <ins className="rounded bg-success/15 px-0.5 text-success underline">
              <span className="sr-only">{tr.diff.added}: </span>
              {part.text}
            </ins>
          </span>
        );
      })}
    </p>
  );
}

/** Hata listesi: orijinal (kırmızı, üstü çizili) → düzeltilmiş (yeşil) · Türkçe kural. */
export function ErrorList({
  errors,
}: {
  errors: readonly { original: string; corrected: string; rule_tr: string; category?: string }[];
}) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {errors.map((e, i) => (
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
  );
}
