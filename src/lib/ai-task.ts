import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { type AiChainReason, type AiFile, AiQuotaError, AiUnavailableError, generateStructured } from "@/lib/ai";
import { AiBudgetError, withAiBudget } from "@/lib/ai-budget";
import { getAiMockMode } from "@/lib/dev/ai-mock";
import { type AiMockMode, isAutomationEmail } from "@/lib/dev/dev-tools";
import type { Database } from "@/lib/supabase/database.types";

// Bütün yapay zekâ özelliklerinin tek giriş noktası (SPEC 3, 7.1, 13):
// ayar (ai_enabled) → günlük bütçe + ai_usage kaydı (withAiBudget) → model zinciri (generateStructured).
// Hata fırlatmaz: sonuç ok:false + sebep döner; arayüz "yarın tekrar dene" gösterir, çekirdek akış sürer.
// Testlerde ve e2e'de sahte mod (AI_MOCK / ef-ai-mock) Gemini'yi hiç çağırmaz.
// Kota kilidi: otomasyon (+e2e) hesabı sahte mod dışında Gemini'ye hiç ulaşamaz (ör. e2e yanlışlıkla
// production sunucuya karşı koşarsa çerez yok sayılır; bu kilit yine de gerçek isteği engeller).

type Db = SupabaseClient<Database>;

/**
 * Kullanıcıya gösterilen sebep (SPEC 7.1; metinler tr.ai.fail).
 * disabled: ayar kapalı · budget: uygulamanın günlük sınırı · quota: Google kotası · busy: model yoğun ·
 * timeout: zaman aşımı · network: bağlantı · billing: Google ücretsiz katmanı kapattı · config: anahtar/model ayarı · invalid_request: istek biçimi · bad_output: bozuk cevap · unavailable: diğer
 */
export type AiFailReason =
  | "disabled"
  | "budget"
  | "quota"
  | "busy"
  | "timeout"
  | "network"
  | "billing"
  | "config"
  | "invalid_request"
  | "bad_output"
  | "unavailable";

export type AiTaskResult<T> = { ok: true; data: T; model: string } | { ok: false; reason: AiFailReason };

export type AiTaskOptions<S extends z.ZodType> = {
  supabase: Db;
  userId: string;
  now: Date;
  /** Kullanıcının "Yapay zekâ açık" ayarı */
  aiEnabled: boolean;
  /** ai_usage.feature */
  feature: string;
  schema: S;
  system: string;
  prompt: string;
  /** İsteğe bağlı inline dosyalar (ses). */
  files?: readonly AiFile[];
  /** Zaman aşımı (varsayılan 20 sn; ses için daha uzun). */
  timeoutMs?: number;
  /** Sahte modda kullanılacak deterministik cevap */
  mock: () => z.infer<S>;
  /** Test için: sahte modu elle ver (verilmezse ortam/çerezden okunur). */
  mockMode?: AiMockMode;
};

export async function runAiTask<S extends z.ZodType>(options: AiTaskOptions<S>): Promise<AiTaskResult<z.infer<S>>> {
  if (!options.aiEnabled) return { ok: false, reason: "disabled" };
  const mode = options.mockMode !== undefined ? options.mockMode : await getAiMockMode();
  const mock =
    mode === "ok"
      ? options.mock
      : mode === "fail"
        ? () => {
            throw new AiUnavailableError("Sahte mod: yapay zekâ hatası.");
          }
        : mode === "quota"
          ? () => {
              throw new AiQuotaError("Sahte mod: kota doldu.");
            }
          : undefined;
  if (!mock && (await isAutomationSession(options.supabase))) return { ok: false, reason: "unavailable" };
  try {
    const { data, model } = await withAiBudget(options.supabase, options.userId, options.now, options.feature, (onAttempt) =>
      generateStructured({
        schema: options.schema,
        system: options.system,
        prompt: options.prompt,
        files: options.files,
        timeoutMs: options.timeoutMs,
        onAttempt,
        mock,
      }),
    );
    return { ok: true, data, model };
  } catch (error) {
    return { ok: false, reason: failReason(error) };
  }
}

/** Oturumdaki hesap otomasyon (+e2e) hesabı mı? Oturum okunamazsa false (gerçek kullanıcı akışı bozulmasın). */
async function isAutomationSession(supabase: Db): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getClaims();
    const email = data?.claims?.email;
    return isAutomationEmail(typeof email === "string" ? email : null);
  } catch {
    return false;
  }
}

const CHAIN_TO_FAIL: Record<AiChainReason, Exclude<AiFailReason, "disabled" | "budget">> = {
  quota: "quota",
  busy: "busy",
  timeout: "timeout",
  network: "network",
  billing: "billing",
  config: "config",
  invalid_request: "invalid_request",
  invalid_output: "bad_output",
  error: "unavailable",
};

export function failReason(error: unknown): Exclude<AiFailReason, "disabled"> {
  if (error instanceof AiBudgetError) return "budget";
  if (error instanceof AiQuotaError) return "quota";
  if (error instanceof AiUnavailableError) return CHAIN_TO_FAIL[error.reason];
  return "unavailable";
}
