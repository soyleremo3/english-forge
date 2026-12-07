import { tr } from "@/i18n/tr";
import { articlesOf, type DeStudyWord } from "@/lib/de/word";

// Artikel renkli Almanca kelime (DE_SPEC 6): der mavi, die kırmızı, das yeşil; renk her zaman yazıyla birlikte.

export const ARTICLE_COLOR: Record<"der" | "die" | "das", string> = {
  der: "text-article-der",
  die: "text-article-die",
  das: "text-article-das",
};

export const ARTICLE_BORDER: Record<"der" | "die" | "das", string> = {
  der: "border-article-der text-article-der",
  die: "border-article-die text-article-die",
  das: "border-article-das text-article-das",
};

export function ArticleWord({
  word,
  className,
}: {
  word: Pick<DeStudyWord, "pos" | "genders" | "pluralOnly" | "lemma">;
  className?: string;
}) {
  const articles = articlesOf(word);
  return (
    <span lang="de" className={className}>
      {articles.map((a, i) => (
        <span key={a}>
          {i > 0 && <span className="text-muted">/</span>}
          <span className={`font-semibold ${ARTICLE_COLOR[a]}`} title={tr.german.articleNames[a]}>
            {a}
          </span>
        </span>
      ))}
      {articles.length > 0 && " "}
      {word.lemma}
    </span>
  );
}
