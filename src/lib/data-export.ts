import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { USER_WORD_SOURCES } from "@/lib/word-bank";

// "Verilerimi indir": kullanıcıya ait bütün tablolar + elle ya da kitaptan eklediği kelimeler, tek JSON.
// Paylaşılan katalog (NGSL kelimeleri) dosyaya girmez; user_words.word_id ile bağlanır.
// Kitap kayıtları, okuma oturumları, sözlük önbelleği, videolar ve konu önerileri dahil; kitap dosyalarının kendisi dahil değil (SPEC 5.8).
// Almanca: user_words.lang ile ayrılır; alıştırma ve ders tabloları (de_*) dahil (DE_SPEC 10).

type Db = SupabaseClient<Database>;

export const USER_TABLES = [
  "profiles",
  "user_words",
  "review_logs",
  "study_days",
  "quiz_attempts",
  "sentences",
  "badges",
  "ai_usage",
  "error_log",
  "journal_entries",
  "books",
  "reading_sessions",
  "word_lookups",
  "videos",
  "video_topics",
  "ielts_attempts",
  "ap_card_states",
  "ap_attempts",
  "ap_answers",
  "de_attempts",
  "de_answers",
  "de_lesson_progress",
] as const;

type UserTable = (typeof USER_TABLES)[number];

const PAGE = 1000;

async function readAll(supabase: Db, table: UserTable, userId: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table} okunamadı: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

export type UserDataExport = {
  app: "EnglishForge";
  version: 1;
  exported_at: string;
  tables: Record<UserTable | "manual_words", unknown[]>;
};

export async function exportUserData(supabase: Db, userId: string, now: Date): Promise<UserDataExport> {
  const entries = await Promise.all(USER_TABLES.map(async (t) => [t, await readAll(supabase, t, userId)] as const));
  const { data: manual, error } = await supabase
    .from("words")
    .select("*")
    .in("source", [...USER_WORD_SOURCES])
    .eq("created_by", userId);
  if (error) throw new Error(`Elle eklenen kelimeler okunamadı: ${error.message}`);
  return {
    app: "EnglishForge",
    version: 1,
    exported_at: now.toISOString(),
    tables: { ...(Object.fromEntries(entries) as Record<UserTable, unknown[]>), manual_words: manual },
  };
}
