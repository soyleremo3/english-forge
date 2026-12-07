/**
 * Geliştirici araçlarını gerektiren uçtan uca testleri çalıştırır: seviye tespiti, cümleler, kelime bankası,
 * veri indirme; günlük test + "Tarihi ileri al" ile ertesi günün tekrarı; seri, dondurma ve haftalık rapor.
 * YALNIZCA otomasyon hesabını (ALLOWED_EMAILS içindeki "+e2e" adresi) kullanır.
 *
 *   1) Bir pencerede: npm run dev   (ya da npm run dev:lan)
 *   2) Başka pencerede: npm run test:e2e:dev
 *
 * - Hesaba her çalıştırmada rastgele bir şifre verilir; şifre yalnızca bellekte durur, yazdırılmaz.
 * - Testler aşamalarla koşar; her aşamadan önce hesabın verisi sıfırlanıp o aşamanın başlangıç durumu hazırlanır.
 *   "login": giriş testleri (doğru şifreyle giriş dahil).
 *   "study": bugünün ilk grubu sunucu tarafında (2 yanlışla) bitirilir.
 *   "gamification": kart yok, zorunlu görev yalnızca Tekrar → açılan her gün kendiliğinden tamamlanır.
 *   "writing": günlük yazı, hata defteri ve hata alıştırması (yapay zekâ sahte modda).
 *   "reading": kitaplık ve okuyucu (yapay zekâ ve Gutenberg sahte modda; Storage dosyaları da temizlenir).
 *   "videos": video ve konu kütüphanesi (yapay zekâ ve YouTube oEmbed sahte modda).
 *   "ielts": IELTS ana ekranı ve Writing Task 1/2 (yapay zekâ sahte modda).
 *   "mobile": 360 px genişlikte bütün ekranlar + klavye açıkken sınav (study ile aynı hazırlık).
 *   "too-easy": "Çok kolay" + geri al, oturum sonu tekrar, hızlı kontrol önerisi (son 10 kelime "çok kolay").
 *   "ap": AP CSA ana ekranı, kavram kartları, pratik, Yanlışlarım, Bugün'deki AP görevi (yapay zekâ yok).
 *   "german": Almanca ana ekranı, tekrar, grup çalışması + sınav, artikel alıştırması, Bugün görevi, "Biraz daha
 *     çalış", Almanca sözlük, Kelimeler EN | DE (yapay zekâ yok). Önceden öğrenilmiş Almanca kartlar eklenir.
 *   "german-leak": Almanca veri eklenince İngilizce sayılar ve akışlar değişmez (sızıntı testi).
 *   "production": yalnızca E2E_PROD=1 ile; geliştirici araçlarının production'da kapalı olduğunu denetler.
 * - Bitince hesabın verisi temizlenir ve şifresi yeniden rastgele yapılır.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ensureNewWordsPlan, loadStudyWords, submitGroupQuiz } from "@/lib/new-words";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { buildQuizItems, expectedAnswer } from "@/lib/study/quiz";
import { getStudyDate } from "@/lib/time";
import type { Database } from "@/lib/supabase/database.types";
import { assertAiMockReady } from "../e2e/support/preflight";
import { loadLocalEnv } from "./load-env";

// E2E_PROD=1 (yayındaki adres) iken koşabilen aşamalar: yapay zekâ çağırmaz, geliştirici araçlarına muhtaç değil.
const PROD_SAFE_PHASES = new Set(["login", "production"]);

async function main() {
  loadLocalEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3000";
  const email = (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim()).find((e) => e.includes("+e2e@"));
  if (!url || !anon || !service) throw new Error("Supabase anahtarları .env.local içinde olmalı.");
  if (!email) throw new Error("ALLOWED_EMAILS içinde '+e2e' adresi yok (ör. ad+e2e@gmail.com).");
  // Kota güvenliği: hesaba dokunmadan önce sunucunun `next dev` olduğunu ve sahte yapay zekâ modunun
  // etkin olduğunu doğrula. Production (E2E_PROD=1) yalnızca yapay zekâsız giriş/production testlerini koşar.
  const prodRun = process.env.E2E_PROD === "1";
  if (!prodRun) await assertAiMockReady(baseUrl);

  const admin = createClient<Database>(url, service, { auth: { persistSession: false } });
  const password = randomBytes(18).toString("base64url");
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  let user = list.users.find((u) => u.email === email);
  if (user) {
    const { error: pwError } = await admin.auth.admin.updateUserById(user.id, { password, email_confirm: true });
    if (pwError) throw new Error(`Otomasyon hesabının şifresi ayarlanamadı: ${pwError.message}`);
  }
  else {
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (!created.data.user) throw new Error("Otomasyon hesabı oluşturulamadı.");
    user = created.data.user;
  }
  const userId = user.id;

  const wipe = async () => {
    for (const t of [
      "de_answers",
      "de_attempts",
      "de_lesson_progress",
      "review_logs",
      "quiz_attempts",
      "sentences",
      "ai_usage",
      "user_words",
      "study_days",
      "badges",
      "error_log",
      "journal_entries",
      "reading_sessions",
      "books",
      "word_lookups",
      "videos",
      "video_topics",
      "ielts_attempts",
      "ap_answers",
      "ap_attempts",
      "ap_card_states",
    ] as const) {
      await admin.from(t).delete().eq("user_id", userId);
    }
    // Otomasyon hesabının elle, kitaptan ya da videodan eklediği kelimeler (paylaşılan katalogda durur).
    await admin.from("words").delete().in("source", ["manual", "book", "video"]).eq("created_by", userId);
    // Kitap dosyaları (Storage, books/<user_id>/...).
    const { data: files } = await admin.storage.from("books").list(userId, { limit: 1000 });
    if (files && files.length > 0) await admin.storage.from("books").remove(files.map((f) => `${userId}/${f.name}`));
  };

  const db = createClient<Database>(url, anon, { auth: { persistSession: false } });
  const signIn = async () => {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const prepareStudy = async (extra: Partial<typeof DEFAULT_SETTINGS> = {}) => {
    // Seviye tespiti başlanmamış: Bugün ekranında davet görünür (SPEC 5.2).
    await admin.from("profiles").upsert(
      {
        user_id: userId,
        settings: { ...DEFAULT_SETTINGS, daily_new: 8, ...extra },
        placement_done_at: null,
        placement_page: null,
        placement_completed_at: null,
        freezes_available: 0,
        weekly_decision_week: null,
      },
      { onConflict: "user_id" },
    );
    // Bugünün grubunu bitir (2 yanlış) — test günlük testten başlar.
    await signIn();
    const now = new Date();
    const ctx = await ensureNewWordsPlan(db, userId, now);
    const ids = ctx.plan.groups[0] ?? [];
    const words = new Map((await loadStudyWords(db, userId, ids)).map((w) => [w.wordId, w]));
    const items = buildQuizItems(ids, "mixed");
    await submitGroupQuiz(
      db,
      userId,
      now,
      0,
      items.map((it, i) => {
        const w = words.get(it.wordId);
        return {
          wordId: it.wordId,
          direction: it.direction,
          appealed: false,
          answer: i < 2 || !w ? "zzzz" : expectedAnswer(w, it.direction).split(",")[0],
        };
      }),
    );
  };

  const prepareGamification = async () => {
    // Kart yok ve zorunlu görev yalnızca Tekrar (Almanca görevi de isteğe bağlı): açılan her gün kendiliğinden tamamlanır.
    await admin.from("profiles").upsert(
      {
        user_id: userId,
        settings: { ...DEFAULT_SETTINGS, daily_new: 8, required_tasks: ["review"], de_required: false },
        placement_completed_at: new Date().toISOString(),
        freezes_available: 0,
        weekly_decision_week: null,
      },
      { onConflict: "user_id" },
    );
  };

  const prepareAi = async () => {
    // Yapay zekâ açık (sahte modda, Gemini çağrılmaz), her tekrar kartı yazılı; grup sınavı UI'dan yapılır.
    await admin.from("profiles").upsert(
      {
        user_id: userId,
        settings: { ...DEFAULT_SETTINGS, daily_new: 8, ai_enabled: true, typed_review_every: 1 },
        placement_completed_at: new Date().toISOString(),
        freezes_available: 0,
        weekly_decision_week: null,
      },
      { onConflict: "user_id" },
    );
  };

  const prepareTooEasy = async () => {
    // Seviye tespiti bitmiş, yapay zekâ açık (sahte mod), günün grubu sınavsız. Bugünün planından SONRA eklenen
    // 10 "çok kolay" kelime en yeni tanıtılanlar olur: son 16'nın 10'u kolay → hızlı kontrol önerisi (SPEC 5.2a).
    await admin.from("profiles").upsert(
      {
        user_id: userId,
        settings: { ...DEFAULT_SETTINGS, daily_new: 8, ai_enabled: true },
        placement_completed_at: new Date().toISOString(),
        quick_check_snooze_until: null,
        freezes_available: 0,
        weekly_decision_week: null,
      },
      { onConflict: "user_id" },
    );
    await signIn();
    const now = new Date();
    await ensureNewWordsPlan(db, userId, now);
    const { data: easyWords, error } = await admin
      .from("words")
      .select("id")
      .eq("source", "ngsl")
      .eq("is_function_word", false)
      .gte("rank", 2500)
      .order("rank")
      .limit(10);
    if (error || !easyWords) throw new Error(`Kelimeler okunamadı: ${error?.message}`);
    const date = getStudyDate(now);
    for (const w of easyWords) {
      await admin.from("user_words").insert({
        user_id: userId,
        word_id: w.id,
        status: "known",
        introduced_on: date,
        known_reason: "too_easy",
        known_at: now.toISOString(),
        status_before_known: "new",
      });
    }
  };

  const prepareGerman = async () => {
    // Almanca (docs/DE_SPEC.md): zorunlu görevler Tekrar + Almanca (de_required varsayılan). Alıştırmalar açılsın diye
    // önceden öğrenilmiş 10 isim + 4 fiil eklenir; 2 isim bugün vadeli (tekrar akışı), kalanlar 5 gün sonra.
    await admin.from("profiles").upsert(
      {
        user_id: userId,
        settings: { ...DEFAULT_SETTINGS, daily_new: 8, required_tasks: ["review"] },
        placement_completed_at: new Date().toISOString(),
        // Almanca seviye tespiti başlanmamış (önceki çalıştırmadan kalan sayfa sıfırlanır).
        de_placement_page: null,
        de_placement_completed_at: null,
        freezes_available: 0,
        weekly_decision_week: null,
      },
      { onConflict: "user_id" },
    );
    const { data: rows, error } = await admin
      .from("words")
      .select("id, lemma, pos, rank, de")
      .eq("lang", "de")
      .in("pos", ["noun", "verb"])
      .gte("rank", 60)
      .order("rank")
      .limit(400);
    if (error || !rows) throw new Error(`Almanca kelimeler okunamadı: ${error?.message}`);
    type Grammar = { genders?: string[] | null; plural_only?: boolean; plural?: string[] | null; aux?: string[] | null; participle?: string[] | null; present?: Record<string, string[]> | null };
    const g = (r: (typeof rows)[number]) => (r.de ?? {}) as Grammar;
    const nouns = rows.filter((r) => r.pos === "noun" && g(r).genders?.length === 1 && !g(r).plural_only && (g(r).plural?.length ?? 0) > 0).slice(0, 10);
    const verbs = rows
      .filter((r) => r.pos === "verb" && (g(r).aux?.length ?? 0) > 0 && (g(r).participle?.length ?? 0) > 0)
      .filter((r) => ["ich", "du", "er", "wir", "ihr", "sie"].every((p) => (g(r).present?.[p]?.length ?? 0) > 0))
      .slice(0, 4);
    if (nouns.length < 10 || verbs.length < 4) throw new Error("Almanca deneme kelimeleri bulunamadı");
    const now = Date.now();
    const day = 86_400_000;
    const card = (dueOffsetDays: number) => ({
      status: "review",
      state: 2,
      stability: 5,
      difficulty: 5,
      reps: 2,
      lapses: 0,
      elapsed_days: 0,
      scheduled_days: 5,
      learning_steps: 0,
      last_review: new Date(now - 5 * day).toISOString(),
      due: new Date(now + dueOffsetDays * day).toISOString(),
      introduced_on: getStudyDate(new Date(now - 6 * day)),
    });
    const insert = [...nouns, ...verbs].map((w, i) => ({ user_id: userId, word_id: w.id, ...card(i < 2 ? -1 : 5) }));
    const { error: insertError } = await admin.from("user_words").insert(insert);
    if (insertError) throw new Error(`Almanca kartlar eklenemedi: ${insertError.message}`);
  };

  // Sıra önemli: önce bugünün ekranları (seviye tespiti, cümleler, kelime bankası), sonra tarihi ileri alan testler.
  const phases = [
    // Giriş testleri otomasyon hesabının (rastgele) şifresiyle: "doğru şifreyle girer" de koşar.
    { name: "login", specs: ["e2e/login.spec.ts"], prepare: prepareGamification },
    {
      name: "study",
      specs: ["e2e/phase1-pages.dev.spec.ts", "e2e/review-daily.dev.spec.ts"],
      prepare: () => prepareStudy(),
    },
    { name: "gamification", specs: ["e2e/gamification.dev.spec.ts"], prepare: prepareGamification },
    // Yapay zekâ (Aşama 2): sahte mod çerezi; Gemini kotası harcanmaz.
    { name: "ai", specs: ["e2e/ai.dev.spec.ts"], prepare: prepareAi },
    // Günlük yazı, hata defteri, "Hatalarımdan çalış", Bugün'deki yeni görevler (SPEC 7.3, 7.4): sahte mod.
    { name: "writing", specs: ["e2e/writing.dev.spec.ts"], prepare: prepareAi },
    // Kitaplık ve okuyucu (SPEC 8.1): sahte yapay zekâ + sahte Gutenberg; ağa ve Gemini'ye çıkılmaz.
    { name: "reading", specs: ["e2e/reading.dev.spec.ts"], prepare: prepareAi },
    // Video ve konu kütüphanesi (SPEC 8.2): sahte yapay zekâ + sahte oEmbed; ağa ve Gemini'ye çıkılmaz.
    { name: "videos", specs: ["e2e/videos.dev.spec.ts"], prepare: prepareAi },
    // IELTS Writing (SPEC 9.1): sahte yapay zekâ; sınav tarihi boş başlar (DEFAULT_SETTINGS).
    { name: "ielts", specs: ["e2e/ielts.dev.spec.ts"], prepare: prepareAi },
    // IELTS Speaking, 4/3/2, Konuşma görevi, rozet (SPEC 9.2, 9.3): sahte yapay zekâ + sahte mikrofon.
    { name: "speaking", specs: ["e2e/speaking.dev.spec.ts"], prepare: prepareAi },
    // IELTS Reading ve Listening alıştırmaları (SPEC 9.4): sahte yapay zekâ.
    { name: "ielts-practice", specs: ["e2e/ielts-practice.dev.spec.ts"], prepare: prepareAi },
    // AP sınavları, AP-1 (docs/AP_SPEC.md): yapay zekâ yok; seviye tespiti bitmiş, AP kaydı yapılmamış.
    { name: "ap", specs: ["e2e/ap.dev.spec.ts"], prepare: prepareGamification },
    // Almanca (docs/DE_SPEC.md): yapay zekâ yok; önceden öğrenilmiş Almanca kartlar.
    { name: "german", specs: ["e2e/german.dev.spec.ts"], prepare: prepareGerman },
    // Almanca → İngilizce sızıntı: yalnızca İngilizce hazırlık (bugünün grubu bitmiş); Almanca veri test içinde eklenir.
    { name: "german-leak", specs: ["e2e/german-leak.dev.spec.ts"], prepare: () => prepareStudy() },
    // 360 px ve klavye kontrolü: bugünün grubu bitmiş, günlük test açık.
    // Her yerde sözlük (SPEC 5.10): bugünün grubu bitmiş, yapay zekâ açık (sahte mod).
    { name: "dictionary", specs: ["e2e/dictionary.dev.spec.ts"], prepare: () => prepareStudy({ ai_enabled: true }) },
    { name: "mobile", specs: ["e2e/mobile-360.dev.spec.ts"], prepare: () => prepareStudy() },
    // "Çok kolay, bir daha sorma", oturum sonu tekrar, hızlı kontrol (SPEC 5.2a, 5.2b, 5.3): sahte yapay zekâ.
    { name: "too-easy", specs: ["e2e/too-easy.dev.spec.ts"], prepare: prepareTooEasy },
    // Yayındaki adrese karşı (E2E_PROD=1, E2E_BASE_URL=https://...). Aksi hâlde testler kendini atlar.
    { name: "production", specs: ["e2e/production.prod.spec.ts"], prepare: prepareGamification },
  ];
  // E2E_SPECS=e2e/x.dev.spec.ts ile yalnızca seçilen dosyalar (kendi aşamalarının hazırlığıyla) koşar.
  const only = process.env.E2E_SPECS?.split(",").map((x) => x.trim());
  // E2E_PROJECT=iphone-safari ile telefon (WebKit) görünümünde koşar.
  const project = process.env.E2E_PROJECT ?? "masaüstü-chromium";

  try {
    let failed = false;
    for (const phase of phases) {
      const specs = only ? phase.specs.filter((x) => only.includes(x)) : phase.specs;
      if (specs.length === 0) continue;
      if (phase.name === "production" && !prodRun) continue;
      if (prodRun && !PROD_SAFE_PHASES.has(phase.name)) {
        console.log(`Atlandı (${phase.name}): E2E_PROD=1 iken yalnızca yapay zekâsız aşamalar koşar.`);
        continue;
      }
      await wipe();
      await phase.prepare();
      console.log(`Hazır (${phase.name}): ${email} — test ${baseUrl} üzerinde başlıyor.`);
      const run = spawnSync("npx", ["playwright", "test", ...specs, `--project=${project}`], {
        stdio: "inherit",
        shell: true,
        env: { ...process.env, E2E_BASE_URL: baseUrl, E2E_DEV: "1", E2E_EMAIL: email, E2E_PASSWORD: password },
      });
      if (run.status !== 0) failed = true;
    }
    process.exitCode = failed ? 1 : 0;
  } finally {
    await wipe();
    await admin.auth.admin.updateUserById(userId, { password: randomBytes(24).toString("base64url") });
    console.log("Otomasyon hesabının verisi temizlendi.");
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? (process.env.E2E_DEBUG ? e.stack : e.message) : e);
  process.exit(1);
});
