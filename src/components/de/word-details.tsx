import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import { AUX_3SG } from "@/lib/de/exercises";
import { DE_PERSON_LABEL, DE_PERSONS, type DeStudyWord } from "@/lib/de/word";

const t = tr.german.card;

// Kartta kelimenin dilbilgisi (DE_SPEC 5): isimde çoğul, fiilde Präsens, Präteritum ve Perfekt.
// Bütün biçimler doğrulanmış kaynak verisinden gelir (words.de); burada üretilmez.

export function GrammarLines({ word }: { word: DeStudyWord }) {
  if (word.pos === "noun") {
    const plural = word.pluralOnly ? t.onlyPlural : word.pluralNone || !word.plural?.length ? t.noPlural : `die ${word.plural.join(" / ")}`;
    return (
      <p className="text-sm text-muted">
        {t.plural}: <span lang="de">{plural}</span>
      </p>
    );
  }
  if (word.pos !== "verb") return null;
  return (
    <div className="space-y-1 text-sm">
      {word.present && (
        <div>
          <p className="text-muted">{t.present}</p>
          <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-3" lang="de">
            {DE_PERSONS.map((p) => (
              <li key={p}>
                <span className="text-muted">{DE_PERSON_LABEL[p]}</span> {word.present?.[p]?.join(" / ") ?? "—"}
              </li>
            ))}
          </ul>
        </div>
      )}
      {word.preterite?.length ? (
        <p>
          <span className="text-muted">{t.preterite}:</span> <span lang="de">er/sie/es {word.preterite.join(" / ")}</span>
        </p>
      ) : null}
      {word.participle?.length && word.aux?.length ? (
        <p>
          <span className="text-muted">{t.perfect}:</span>{" "}
          <span lang="de">er/sie/es {word.aux.map((a) => `${AUX_3SG[a]} ${word.participle?.[0] ?? ""}`).join(" / ")}</span>
        </p>
      ) : null}
    </div>
  );
}

export function MeaningLines({ word }: { word: DeStudyWord }) {
  return (
    <div className="space-y-2">
      <ul className="space-y-0.5 text-lg" lang="tr">
        {word.meanings.map((m) => (
          <li key={m.text}>
            {m.text}
            {m.origin === "claude" && <span className="ml-2 text-xs text-muted">({t.claudeMeaning})</span>}
          </li>
        ))}
      </ul>
      {word.exampleDe && (
        <div className="space-y-0.5 text-sm">
          <p className="text-muted">{t.example}</p>
          <TappableText as="p" lang="de" context="german">
            {word.exampleDe}
          </TappableText>
          {word.exampleTr && (
            <p lang="tr" className="text-muted">
              {word.exampleTr}
            </p>
          )}
        </div>
      )}
      {word.cefr && <p className="text-xs text-muted">{t.estimated(word.cefr)}</p>}
    </div>
  );
}
