import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { endOfStudyDay, getStudyDate } from "@/lib/time";

// Vadesi gelmiş AP kartı sayısı (docs/AP_SPEC.md 8). Bugün ekranı (study-days.ts) ve AP sunucu kodu kullanır;
// ayrı dosyada durur ki study-days ile ap-server birbirini içe aktarmasın.

export async function countApDue(supabase: SupabaseClient<Database>, userId: string, now: Date): Promise<number> {
  const { count, error } = await supabase
    .from("ap_card_states")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("subject", "ap_csa")
    .lt("due", endOfStudyDay(getStudyDate(now)).toISOString());
  if (error) throw new Error(`AP kartları sayılamadı: ${error.message}`);
  return count ?? 0;
}
