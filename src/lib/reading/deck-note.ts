// "Desteme ekle" notu (SPEC 5.10, 8.1): kelimenin nerede görüldüğü user_words.notes'a yazılır. Saf.

/** Kelimenin eklendiği yer. Kitap 'book', video 'video', uygulamanın diğer yerleri 'manual' kaynağıdır. */
export const DECK_SOURCES = ["book", "video", "manual"] as const;
export type DeckSource = (typeof DECK_SOURCES)[number];

/** Uygulama içindeki ekran (not önekinde gösterilir). */
export const DICTIONARY_CONTEXTS = [
  "reader",
  "video",
  "card",
  "words",
  "sentences",
  "journal",
  "errors",
  "quiz",
  "ielts",
  "speaking",
  "weekly",
  "ap",
  "german",
] as const;
export type DictionaryContext = (typeof DICTIONARY_CONTEXTS)[number];

export const NOTE_MAX = 2000;

/** Notlara cümleyi ekler (aynısı varsa eklemez), en fazla 2000 karakter. */
export function appendNote(notes: string | null, sentence: string, source: DeckSource, contextLabel?: string): string {
  const prefix = source === "video" ? "🎬" : source === "book" ? "📖" : `📝${contextLabel ? ` ${contextLabel}:` : ""}`;
  const line = `${prefix} ${sentence}`;
  if (!notes) return line;
  if (notes.includes(sentence)) return notes;
  return `${notes}\n${line}`.slice(-NOTE_MAX);
}
