// Okuyucuda dokunulan kelimeyi ve içinde geçtiği cümleyi metinden çıkarır (SPEC 8.1). Saf; DOM'a dokunmaz.

const WORD_CHAR_EN = /[A-Za-z'’-]/;
/** Almanca metin (DE_SPEC 10): ä ö ü ß de kelime harfidir. */
const WORD_CHAR_DE = /[A-Za-zÄÖÜäöüß'’-]/;

export type WordHit = { word: string; start: number; end: number };

/** Metindeki `offset` konumundaki İngilizce kelime (baştaki/sondaki kesme işareti ve tire atılır). */
export function wordAt(text: string, offset: number, lang: "en" | "de" = "en"): WordHit | null {
  const WORD_CHAR = lang === "de" ? WORD_CHAR_DE : WORD_CHAR_EN;
  if (offset < 0 || offset > text.length) return null;
  let i = Math.min(offset, text.length - 1);
  // Kelimenin hemen sonrasına dokunulduysa bir geri bak.
  if (i > 0 && !WORD_CHAR.test(text[i] ?? "") && WORD_CHAR.test(text[i - 1] ?? "")) i--;
  if (!WORD_CHAR.test(text[i] ?? "")) return null;
  let start = i;
  let end = i + 1;
  while (start > 0 && WORD_CHAR.test(text[start - 1] ?? "")) start--;
  while (end < text.length && WORD_CHAR.test(text[end] ?? "")) end++;
  let word = text.slice(start, end);
  const lead = word.match(/^['’-]+/)?.[0].length ?? 0;
  const trail = word.match(/['’-]+$/)?.[0].length ?? 0;
  word = word.slice(lead, word.length - trail);
  if (!(lang === "de" ? /[A-Za-zÄÖÜäöüß]/ : /[A-Za-z]/).test(word)) return null;
  return { word, start: start + lead, end: end - trail };
}

/** `offset`'i içeren cümle (. ! ? ya da satır sonuyla ayrılır), boşlukları sadeleştirilmiş, en fazla 400 karakter. */
export function sentenceAt(text: string, offset: number, max = 400): string {
  const isEnd = (ch: string | undefined) => ch === "." || ch === "!" || ch === "?" || ch === "\n";
  let start = Math.max(0, Math.min(offset, text.length));
  while (start > 0 && !isEnd(text[start - 1])) start--;
  let end = Math.max(0, Math.min(offset, text.length));
  while (end < text.length && !isEnd(text[end])) end++;
  if (end < text.length && text[end] !== "\n") end++;
  // Kapanış tırnağı cümleye dahil.
  while (end < text.length && /["'”’)]/.test(text[end] ?? "")) end++;
  const sentence = text.slice(start, end).replace(/\s+/g, " ").trim();
  if (sentence.length <= max) return sentence;
  // Çok uzunsa dokunulan yerin çevresi.
  const rel = offset - start;
  const from = Math.max(0, Math.min(sentence.length - max, rel - Math.floor(max / 2)));
  return sentence.slice(from, from + max).trim();
}
