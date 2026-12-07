import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { endOfStudyDay, getStudyDate } from "@/lib/time";

// Vadesi gelmiş Almanca kart sayısı (docs/DE_SPEC.md 5, 9). Bugün ekranı (study-days.ts) ve de-server kullanır;
// ayrı dosyada durur ki study-days ile de-server birbirini içe aktarmasın.

export async function countDeDue(supabase: SupabaseClient<Database>, userId: string, now: Date): Promise<number> {
  const { count, error } = await supabase
    .from("user_words")
    .select("id", { count: "exact", head: true })
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .lt("due", endOfStudyDay(getStudyDate(now)).toISOString());
  if (error) throw new Error(`Almanca tekrar kartları sayılamadı: ${error.message}`);
  return count ?? 0;
}
