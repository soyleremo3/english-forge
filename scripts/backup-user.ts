/**
 * Gerçek hesabın çalışma verisini SALT-OKUNUR olarak yerel klasöre yedekler (DE_SPEC, DE-1).
 *
 *   npx tsx --conditions=react-server scripts/backup-user.ts
 *
 * - Hesap: ALLOWED_EMAILS içinde "+e2e" ve "+test" içermeyen ilk adres. E-posta yazdırılmaz.
 * - Tablolar: user_words, review_logs, study_days, profiles. Yalnızca SELECT.
 * - Çıktı: .cache/backup/<YYYY-MM-DD>/<tablo>.json (gitignore). Dosyalara e-posta, anahtar ya da token yazılmaz.
 * - Ekrana yalnızca satır sayıları basılır.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv } from "./load-env";
import type { Database } from "@/lib/supabase/database.types";

const ROOT = process.cwd();
const TABLES = ["user_words", "review_logs", "study_days", "profiles"] as const;
const PAGE = 1000;

loadLocalEnv(ROOT);

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY .env.local içinde olmalı.");

  const email = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .find((e) => e && !e.includes("+e2e@") && !e.includes("+test@"));
  if (!email) throw new Error("ALLOWED_EMAILS içinde gerçek hesap adresi bulunamadı.");

  const admin = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let userId: string | null = null;
  for (let page = 1; page <= 20 && !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Kullanıcı listesi okunamadı: ${error.message}`);
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (data.users.length < 100) break;
  }
  if (!userId) throw new Error("Gerçek hesap Supabase'de bulunamadı.");

  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(ROOT, ".cache", "backup", day);
  mkdirSync(dir, { recursive: true });

  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from(table)
        .select("*")
        .eq("user_id", userId)
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`${table} okunamadı: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    writeFileSync(path.join(dir, `${table}.json`), JSON.stringify({ table, exported_at: new Date().toISOString(), rows }, null, 2));
    console.log(`${table}: ${rows.length} satır`);
  }
  console.log(`Yedek: .cache/backup/${day}/ (repoya girmez)`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
