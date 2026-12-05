// Geliştirici araçları (yalnızca `next dev`). Production'da görünmez ve çalışmaz:
// her giriş noktası isDevToolsEnabled() ile korunur.

/** Simüle edilen gün kaydırmasının tutulduğu çerez. */
export const DEV_DAY_OFFSET_COOKIE = "ef-dev-day-offset";

const MAX_OFFSET_DAYS = 3650;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isDevToolsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "development";
}

/** Test kullanıcısı mı? Kural: e-postanın yerel kısmı "+test" ya da otomasyon için "+e2e" ile biter. */
export function isTestEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && /\+(test|e2e)@/i.test(email.trim());
}

/**
 * Otomasyon (e2e) hesabı mı? Kural: e-postanın yerel kısmı "+e2e" ile biter.
 * Bu hesap gerçek Gemini'yi asla çağıramaz (src/lib/ai-task.ts): yalnızca sahte modda yapay zekâ cevabı alır.
 */
export function isAutomationEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && /\+e2e@/i.test(email.trim());
}

/** Çerez değerini güvenle gün sayısına çevirir (0–3650, geçersizse 0). */
export function parseDayOffset(value: string | undefined): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, MAX_OFFSET_DAYS);
}

export function shiftDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

/**
 * Yapay zekâ sahte modu çerezi (e2e): "ok" = sahte cevap, "fail" = Gemini hatası gibi davran,
 * "quota" = Google kotası dolmuş gibi davran (hata mesajlarını denemek için).
 */
export const AI_MOCK_COOKIE = "ef-ai-mock";

export type AiMockMode = "ok" | "fail" | "quota" | null;

/**
 * Sahte yapay zekâ modu (Gemini kotası harcanmasın). Production'da her zaman kapalı.
 * Önce AI_MOCK ortam değişkeni (birim testleri, betikler), sonra yalnızca `next dev`'de çerez (e2e).
 */
export function resolveAiMockMode(
  cookieValue: string | undefined,
  env: Record<string, string | undefined> = process.env,
): AiMockMode {
  if (env.NODE_ENV === "production") return null;
  const parse = (v: string | undefined): AiMockMode => (v === "ok" || v === "fail" || v === "quota" ? v : null);
  return parse(env.AI_MOCK) ?? (isDevToolsEnabled(env) ? parse(cookieValue) : null);
}

/** Sahte Gutenberg modu çerezi (e2e): "1" = Gutendex/Gutenberg yerine yerel deneme kitabı. */
export const GUTENBERG_MOCK_COOKIE = "ef-gutenberg-mock";

/**
 * Sahte Gutenberg modu (testler ağa çıkmasın). Production'da her zaman kapalı.
 * Önce GUTENBERG_MOCK=1 ortam değişkeni, sonra yalnızca `next dev`'de çerez (e2e).
 */
export function resolveGutenbergMock(
  cookieValue: string | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production") return false;
  if (env.GUTENBERG_MOCK === "1") return true;
  return isDevToolsEnabled(env) && cookieValue === "1";
}

/** Sahte YouTube oEmbed çerezi (e2e): "1" = YouTube'a çıkmadan sahte başlık (SPEC 8.2). */
export const OEMBED_MOCK_COOKIE = "ef-oembed-mock";

/**
 * Sahte oEmbed modu (testler ağa çıkmasın). Production'da her zaman kapalı.
 * Önce OEMBED_MOCK=1 ortam değişkeni, sonra yalnızca `next dev`'de çerez (e2e).
 */
export function resolveOembedMock(
  cookieValue: string | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production") return false;
  if (env.OEMBED_MOCK === "1") return true;
  return isDevToolsEnabled(env) && cookieValue === "1";
}
