/**
 * data/de/words.json dosyasını Supabase words tablosuna upsert eder (docs/DE_SPEC.md 3, 12).
 *
 *   npm run de:seed
 *
 * Yalnızca lang='de', source='de_core' satırlarına yazar; İngilizce satırlara dokunmaz.
 * Doğrulama kaydı (verification.json) geçmeyen kelime yüklenmez.
 * SUPABASE_SERVICE_ROLE_KEY yalnızca bu betikte, yerelde kullanılır. Anahtar asla yazdırılmaz.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { deWordHash, DE_VERIFICATION_PATH, loadDeWords } from "@/lib/de/content";
import type { Database, TablesInsert } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { loadLocalEnv } from "./load-env";

const CHUNK = 300;

loadLocalEnv(process.cwd());

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY .env.local içinde olmalı.");

  const words = loadDeWords();
  const verification = JSON.parse(readFileSync(DE_VERIFICATION_PATH, "utf8")) as {
    items: Record<string, { hash: string; result: string }>;
  };
  const stale = words.filter((w) => verification.items[w.lemma]?.result !== "pass" || verification.items[w.lemma]?.hash !== deWordHash(w));
  if (stale.length) throw new Error(`${stale.length} kelime doğrulanmamış (ör. ${stale[0].lemma}). Önce npm run de:verify.`);

  const rows: TablesInsert<"words">[] = words.map((w) => ({
    lang: "de",
    source: "de_core",
    lemma: w.lemma,
    rank: w.rank,
    pos: w.pos,
    tr_meanings: w.tr_meanings.map((m) => m.text),
    en_alternatives: [],
    en_definition: null,
    example_en: null,
    example_tr: w.example_tr,
    cefr: w.cefr,
    is_function_word: false,
    de: {
      genders: w.genders ?? null,
      plural: w.plural ?? null,
      plural_none: w.plural_none ?? false,
      plural_only: w.plural_only ?? false,
      present: w.present ?? null,
      preterite: w.preterite ?? null,
      participle: w.participle ?? null,
      aux: w.aux ?? null,
      meanings: w.tr_meanings,
      example_de: w.example_de,
      cefr_estimated: true,
      topic: w.topic,
      forms: [...new Set([w.lemma, ...w.forms].map((f) => f.toLowerCase()))],
      source_ids: w.source_ids,
    } as unknown as JsonValue,
  }));

  const supabase = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  console.log(`${rows.length} Almanca kelime yükleniyor…`);
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from("words").upsert(rows.slice(i, i + CHUNK), { onConflict: "lang,source,lemma,created_by" });
    if (error) throw new Error(`Upsert başarısız (${error.code}): ${error.message}`);
    console.log(`  ✓ ${Math.min(i + CHUNK, rows.length)}/${rows.length}`);
  }
  const { count, error } = await supabase.from("words").select("*", { count: "exact", head: true }).eq("lang", "de");
  if (error) throw new Error(error.message);
  console.log(`Bitti. words tablosunda ${count} Almanca kelime var.`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
