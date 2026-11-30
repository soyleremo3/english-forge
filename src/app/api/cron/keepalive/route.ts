import { createClient } from "@supabase/supabase-js";
import { isCronAuthorized } from "@/lib/cron-auth";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

// Supabase Free projesi 1 hafta hareketsiz kalınca duraklar (SPEC 3). Vercel Cron günde bir kez çağırır
// (vercel.json). CRON_SECRET ile korunur; veritabanına tek bir hafif sorgu yapar.
export async function GET(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401, headers });
  }

  const { url, key } = getSupabaseEnv();
  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } });
  // Oturumsuz istek: RLS satır döndürmese de sorgu Postgres'e ulaşır, proje "etkin" sayılır.
  const { error } = await supabase.from("words").select("id").limit(1);
  if (error) return Response.json({ ok: false }, { status: 502, headers });
  return Response.json({ ok: true }, { headers });
}
