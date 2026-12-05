import "server-only";
import { google } from "@ai-sdk/google";
import { APICallError, generateText, Output } from "ai";
import type { z } from "zod";

// Yapay zekâ katmanı (docs/SPEC.md 7.1).
// - Yalnızca sunucuda ve betiklerde çalışır (server-only).
// - GEMINI_MODELS sırayla denenir; hata, zaman aşımı ya da kota durumunda sıradakine geçilir.
// - Çıktı zod şemasıyla doğrulanır.
// Kullanım kaydı ve günlük bütçe (ai_usage) çağıran katmanda, onAttempt ile yapılır.

export const AI_TIMEOUT_MS = 20_000;

/** Bütün modellerin kotası doldu. "Yarın tekrar dene" durumu. */
export class AiQuotaError extends Error {
  constructor(message = "Bütün Gemini modellerinin kotası doldu.") {
    super(message);
    this.name = "AiQuotaError";
  }
}

/** Hiçbir model geçerli bir cevap üretemedi (kota dışı sebepler). `reason` zincirin tek sebebidir (SPEC 7.1). */
export class AiUnavailableError extends Error {
  readonly reason: AiChainReason;
  constructor(message: string, options?: { cause?: unknown; reason?: AiChainReason }) {
    super(message, options);
    this.name = "AiUnavailableError";
    this.reason = options?.reason ?? "error";
  }
}

/** Başarısız denemenin sebebi (SPEC 7.1; ai_usage.reason). */
export type AiAttemptReason =
  | "quota"
  | "busy"
  | "timeout"
  | "network"
  | "billing"
  | "config"
  | "invalid_request"
  | "invalid_output"
  | "error";

export type AiAttempt = {
  model: string;
  ok: boolean;
  /** Başarısızsa kısa sebep. */
  reason?: AiAttemptReason;
  /** Başarısızsa ve varsa HTTP durum kodu. */
  statusCode?: number;
  /** Başarısızsa Google'ın kısa hata mesajı (anahtar ve e-posta silinmiş, en fazla 300 karakter). */
  message?: string;
};

export function getModelChain(raw: string | undefined = process.env.GEMINI_MODELS): string[] {
  const models = (raw ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => m.length > 0);
  if (models.length === 0) {
    throw new AiUnavailableError("GEMINI_MODELS boş. .env.local içine model adlarını yaz.");
  }
  return models;
}

export function isQuotaError(error: unknown): boolean {
  if (APICallError.isInstance(error)) {
    if (error.statusCode === 429) return true;
    if (error.responseBody?.includes("RESOURCE_EXHAUSTED")) return true;
  }
  return error instanceof Error && /RESOURCE_EXHAUSTED|quota/i.test(error.message);
}

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError" || /timed? ?out/i.test(error.message))
  );
}

/** Model cevap verdi ama çıktı şemaya uymadı ya da boş geldi. */
const INVALID_OUTPUT_ERRORS = new Set([
  "AI_NoObjectGeneratedError",
  "AI_NoOutputGeneratedError",
  "AI_TypeValidationError",
  "AI_JSONParseError",
  "ZodError",
]);

const NETWORK_PATTERN = /fetch failed|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket hang up|network/i;

/** Bağlantı hatası: istek Google'a ulaşamadı ya da yolda koptu (HTTP cevabı yok). */
export function isNetworkError(error: unknown): boolean {
  if (APICallError.isInstance(error) && error.statusCode !== undefined) return false;
  for (let e: unknown = error, depth = 0; e instanceof Error && depth < 4; e = e.cause, depth++) {
    const code = (e as { code?: unknown }).code;
    if (NETWORK_PATTERN.test(e.message) || (typeof code === "string" && NETWORK_PATTERN.test(code))) return true;
  }
  return false;
}

/** 401/403/404: geçersiz anahtar, izin yok, bulunamayan model. Yeniden denemek düzeltmez. */
function isConfigError(error: unknown): boolean {
  return APICallError.isInstance(error) && [401, 403, 404].includes(error.statusCode ?? 0);
}

const BILLING_PATTERN = /free tier is not available|set up billing|billing (?:is )?(?:not enabled|required)|BILLING_DISABLED/i;

/** 403 + "ücretsiz katman bu proje için kullanılamıyor / faturalandırma gerekli" (SPEC 7.1). */
function isBillingError(error: unknown): boolean {
  return APICallError.isInstance(error) && error.statusCode === 403 && BILLING_PATTERN.test(`${error.responseBody ?? ""} ${error.message}`);
}

/** 400 (kota dışı): istek ya da şema Google'a uymadı. */
function isInvalidRequestError(error: unknown): boolean {
  return APICallError.isInstance(error) && error.statusCode === 400;
}

export const AI_ERROR_MESSAGE_MAX = 300;

/**
 * Google'ın kısa hata mesajı (ai_usage.error_message). Cevap gövdesindeki error.message okunur; yoksa hatanın
 * kendi mesajı. API anahtarı, anahtar biçimindeki dizgiler ve e-posta adresleri silinir.
 */
export function safeErrorMessage(error: unknown, apiKey: string | undefined = process.env.GOOGLE_GENERATIVE_AI_API_KEY): string | undefined {
  let text: string | undefined;
  if (APICallError.isInstance(error) && error.responseBody) {
    try {
      const body = JSON.parse(error.responseBody) as { error?: { message?: unknown } };
      if (typeof body.error?.message === "string") text = body.error.message;
    } catch {
      text = error.responseBody;
    }
  }
  if (!text && error instanceof Error) text = `${error.name}: ${error.message}`;
  if (!text) return undefined;
  if (apiKey) text = text.split(apiKey).join("[anahtar]");
  text = text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[anahtar]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[e-posta]")
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, AI_ERROR_MESSAGE_MAX);
}

export function statusCodeOf(error: unknown): number | undefined {
  return APICallError.isInstance(error) ? error.statusCode : undefined;
}

export function classifyAiError(error: unknown): AiAttemptReason {
  if (isQuotaError(error)) return "quota";
  if (isTransientError(error)) return "busy";
  if (isTimeoutError(error)) return "timeout";
  if (isBillingError(error)) return "billing";
  if (isConfigError(error)) return "config";
  if (isInvalidRequestError(error)) return "invalid_request";
  if (isNetworkError(error)) return "network";
  if (error instanceof Error && INVALID_OUTPUT_ERRORS.has(error.name)) return "invalid_output";
  return "error";
}

/** Tek bir kullanıcı sebebi (SPEC 7.1): bütün denemeler kota → quota; yoksa öncelik sırası. */
export type AiChainReason =
  | "quota"
  | "billing"
  | "network"
  | "config"
  | "invalid_request"
  | "timeout"
  | "busy"
  | "invalid_output"
  | "error";

const CHAIN_PRIORITY: readonly AiChainReason[] = [
  "billing",
  "network",
  "config",
  "invalid_request",
  "timeout",
  "busy",
  "invalid_output",
  "error",
];

export function chainReason(reasons: readonly AiAttemptReason[]): AiChainReason {
  if (reasons.length === 0) return "error";
  if (reasons.every((r) => r === "quota")) return "quota";
  return CHAIN_PRIORITY.find((p) => reasons.includes(p)) ?? "error";
}

export type GenerateStructuredOptions<S extends z.ZodType> = {
  schema: S;
  system: string;
  prompt: string;
  /** İsteğe bağlı dosyalar (ör. Speaking ses kayıtları, SPEC 9.2); istemin ardından sırayla eklenir. */
  files?: readonly AiFile[];
  /** Varsayılan 20 sn (SPEC 7.1). */
  timeoutMs?: number;
  /** Her model denemesinden sonra çağrılır (ai_usage kaydı, konsol ilerlemesi). */
  onAttempt?: (attempt: AiAttempt) => void | Promise<void>;
  /** Test için: model sırasını elle ver. */
  models?: string[];
  /** Modelin düşünme düzeyi. Kısa, yapılandırılmış işler için "minimal" yeterli ve hızlı. */
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  /** Geçici yoğunlukta (503) aynı modeli yeniden denemeden önce beklenecek süreler. */
  retryDelaysMs?: readonly number[];
  /**
   * Sahte cevap (testler ve e2e; Gemini kotası harcanmaz). Verilirse ağ çağrısı yapılmaz: dönen değer şemayla
   * doğrulanır ve tek bir "mock" denemesi olarak onAttempt'e bildirilir. Hata fırlatırsa başarısız deneme sayılır.
   */
  mock?: () => unknown;
};

export const MOCK_MODEL = "mock";

/** İsteğe inline eklenen dosya (Gemini'nin kabul ettiği MIME türüyle). */
export type AiFile = {
  data: Uint8Array;
  mediaType: string;
  /** Dosyanın hemen önüne eklenen kısa metin (ör. "Recording 2"): model birden çok dosyayı karıştırmasın. */
  label?: string;
};

const DEFAULT_RETRY_DELAYS_MS = [2_000, 5_000] as const;

/** 503 "high demand" gibi geçici sunucu hataları: aynı model kısa süre sonra tekrar denenir. */
export function isTransientError(error: unknown): boolean {
  return APICallError.isInstance(error) && (error.statusCode === 503 || error.statusCode === 500);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function generateStructured<S extends z.ZodType>(
  options: GenerateStructuredOptions<S>,
): Promise<{ data: z.infer<S>; model: string }> {
  if (options.mock) return runMock(options, options.mock);
  const models = options.models ?? getModelChain();
  const timeout = options.timeoutMs ?? AI_TIMEOUT_MS;
  const retryDelays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  let lastError: unknown;
  const reasons: AiAttemptReason[] = [];

  for (const model of models) {
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const { output } = await generateText({
          model: google(model),
          system: options.system,
          ...(options.files && options.files.length > 0
            ? {
                messages: [
                  {
                    role: "user" as const,
                    content: [
                      { type: "text" as const, text: options.prompt },
                      ...options.files.flatMap((f) => [
                        ...(f.label ? [{ type: "text" as const, text: f.label }] : []),
                        { type: "file" as const, data: f.data, mediaType: f.mediaType },
                      ]),
                    ],
                  },
                ],
              }
            : { prompt: options.prompt }),
          output: Output.object({ schema: options.schema }),
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(timeout),
          providerOptions: {
            google: { thinkingConfig: { thinkingLevel: options.thinkingLevel ?? "minimal" } },
          },
        });
        // Output.object şemayla doğrular; yine de tipi kesinleştirmek için bir kez daha parse et.
        const data = options.schema.parse(output) as z.infer<S>;
        await options.onAttempt?.({ model, ok: true });
        return { data, model };
      } catch (error) {
        lastError = error;
        if (isTransientError(error) && attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        const reason = classifyAiError(error);
        reasons.push(reason);
        await options.onAttempt?.({ model, ok: false, reason, statusCode: statusCodeOf(error), message: safeErrorMessage(error) });
        break;
      }
    }
  }

  const reason = chainReason(reasons);
  if (reason === "quota") throw new AiQuotaError();
  throw new AiUnavailableError("Hiçbir Gemini modeli cevap veremedi.", { cause: lastError, reason });
}

async function runMock<S extends z.ZodType>(
  options: GenerateStructuredOptions<S>,
  mock: () => unknown,
): Promise<{ data: z.infer<S>; model: string }> {
  try {
    const data = options.schema.parse(mock()) as z.infer<S>;
    await options.onAttempt?.({ model: MOCK_MODEL, ok: true });
    return { data, model: MOCK_MODEL };
  } catch (error) {
    const reason: AiAttemptReason =
      error instanceof AiQuotaError ? "quota" : error instanceof AiUnavailableError ? error.reason : "error";
    await options.onAttempt?.({ model: MOCK_MODEL, ok: false, reason });
    if (error instanceof AiQuotaError || error instanceof AiUnavailableError) throw error;
    throw new AiUnavailableError("Sahte yapay zekâ cevabı geçersiz.", { cause: error });
  }
}
