import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ERROR_SOURCES, type ErrorEntry, type ErrorLogItem, type ErrorSource, isErrorCategory } from "@/lib/error-log";
import type { Database, Json } from "@/lib/supabase/database.types";

// Hata defteri (SPEC 7.4): okuma ve yazma. Yazma log_errors RPC'siyle: aynı hata yeniden gelirse
// yeni satır açılmaz, times_seen artar (aynı anahtar: kategori + orijinal + düzeltilmiş).

type Db = SupabaseClient<Database>;

const ENTRY_COLUMNS =
  "id, source, original, corrected, category, rule_tr, example, example_corrected, times_seen, last_seen" as const;

/** Hataları deftere yazar. Hata atmaz: defter yazılamazsa asıl akış (cümle/yazı kaydı) bozulmasın. */
export async function logErrors(
  supabase: Db,
  source: ErrorSource,
  items: readonly ErrorLogItem[],
  now: Date,
): Promise<boolean> {
  if (items.length === 0) return true;
  const { error } = await supabase.rpc("log_errors", {
    p_source: source,
    p_items: items as unknown as Json,
    p_now: now.toISOString(),
  });
  if (error) console.error("Hata defteri yazılamadı:", error.message);
  return !error;
}

type Row = {
  id: number;
  source: string;
  original: string;
  corrected: string;
  category: string;
  rule_tr: string;
  example: string | null;
  example_corrected: string | null;
  times_seen: number;
  last_seen: string;
};

function toEntry(r: Row): ErrorEntry {
  return {
    id: r.id,
    source: ((ERROR_SOURCES as readonly string[]).includes(r.source) ? r.source : "sentence") as ErrorSource,
    original: r.original,
    corrected: r.corrected,
    category: isErrorCategory(r.category) ? r.category : "other",
    ruleTr: r.rule_tr,
    example: r.example,
    exampleCorrected: r.example_corrected,
    timesSeen: r.times_seen,
    lastSeen: r.last_seen,
  };
}

/** Hata defteri: en sık görülen üstte (eşitlikte en yeni). */
export async function loadErrorLog(
  supabase: Db,
  userId: string,
  limit = 500,
  opts: { excludeSources?: readonly ErrorSource[] } = {},
): Promise<ErrorEntry[]> {
  let query = supabase.from("error_log").select(ENTRY_COLUMNS).eq("user_id", userId);
  if (opts.excludeSources && opts.excludeSources.length > 0) {
    query = query.not("source", "in", `(${opts.excludeSources.join(",")})`);
  }
  const { data, error } = await query
    .order("times_seen", { ascending: false })
    .order("last_seen", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Hata defteri okunamadı: ${error.message}`);
  return data.map(toEntry);
}
