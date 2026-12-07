import { createHash } from "node:crypto";
import { type DeLesson, lessonBasisTargets, lessonGermanTexts, lessonTokens } from "@/lib/de/grammar";

// Ders doğrulamasının Node tarafı (scripts/de-verify.ts ve içerik testi). İstemciye girmez.

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** Dersin bütün içeriğinin özeti: herhangi bir değişiklik yeniden doğrulama ister. */
export function lessonHash(lesson: DeLesson): string {
  return createHash("sha256").update(JSON.stringify(canonical(lesson))).digest("hex").slice(0, 32);
}

/** Biçim kontrolüne girecek kelimeler (özel adlar hariç). */
export function lessonNeededTokens(lesson: DeLesson): string[] {
  const names = new Set(lesson.names);
  return [...new Set(lessonGermanTexts(lesson).flatMap(lessonTokens))].filter((t) => !names.has(t));
}

/** Cümle başındaki büyük harf: "Wohnst" → "wohnst" de denenir. */
export function tokenKnown(token: string, known: ReadonlySet<string>): boolean {
  return known.has(token) || known.has(token.charAt(0).toLowerCase() + token.slice(1));
}

export type RawForm = { form: string; tags: string[] };
export type RawLessonData = {
  /** "lemma|pos" → KAIKKI-EN-DE biçimleri (bütün girdiler) */
  forms: ReadonlyMap<string, RawForm[]>;
  /** edat → KAIKKI-DE anlam etiketleri ("with-dative", "with-accusative") */
  prepTags: ReadonlyMap<string, ReadonlySet<string>>;
  /** "biçim|pos" → KAIKKI-EN-DE anlamları (etiketler + form_of hedefleri) */
  senses: ReadonlyMap<string, RawSenseInfo[]>;
};

export type RawSenseInfo = { tags: string[]; of: string[] };

/** Ham kaynak dayanaklarının sorunları. */
export function rawBasisProblems(lesson: DeLesson, raw: RawLessonData): string[] {
  const problems: string[] = [];
  for (const { where, text, basis } of lessonBasisTargets(lesson)) {
    if ("p" in basis) {
      const forms = raw.forms.get(`${basis.p}|${basis.pos}`);
      if (!forms) {
        problems.push(`${where}: kaynakta ${basis.p} (${basis.pos}) yok`);
        continue;
      }
      const matching = forms.filter((f) => basis.tags.every((t) => f.tags.includes(t))).map((f) => f.form);
      const tokens = new Set(lessonTokens(text));
      if (!matching.some((m) => lessonTokens(m).length > 0 && lessonTokens(m).every((t) => tokens.has(t)))) {
        problems.push(`${where}: ${basis.p} [${basis.tags.join(", ")}] kaynakta ${matching.join(" / ") || "-"}; metin: ${text}`);
      }
    }
    if ("f" in basis) {
      const ok = (raw.senses.get(`${basis.f}|${basis.pos}`) ?? []).some((sense) => sense.of.includes(basis.of) && basis.tags.every((t) => sense.tags.includes(t)));
      if (!ok) problems.push(`${where}: ${basis.f} kaynakta ${basis.of} kelimesinin [${basis.tags.join(", ")}] biçimi değil`);
      if (!lessonTokens(text).includes(basis.f)) problems.push(`${where}: ${basis.f} metinde yok`);
    }
    if ("prep" in basis && !raw.prepTags.get(basis.prep)?.has(`with-${basis.case}`)) {
      problems.push(`${where}: ${basis.prep} kaynakta ${basis.case} ile işaretli değil`);
    }
  }
  return problems;
}
