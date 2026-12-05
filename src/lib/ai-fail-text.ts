import type { AiFailReason } from "@/lib/ai-task";
import { tr } from "@/i18n/tr";

// Yapay zekâ hata sebebinin Türkçe metni (SPEC 7.1). Bütün ekranlar bunu kullanır; istemcide de çalışır
// (ai-task'tan yalnızca tip alınır).

const REASONS: readonly AiFailReason[] = [
  "disabled",
  "budget",
  "quota",
  "busy",
  "timeout",
  "network",
  "billing",
  "config",
  "invalid_request",
  "bad_output",
  "unavailable",
];

export function isAiFailReason(value: unknown): value is AiFailReason {
  return typeof value === "string" && (REASONS as readonly string[]).includes(value);
}

/** Sebebin metni; bilinmeyen değer "unavailable" sayılır. `extra` ekranın kendi ek cümlesidir. */
export function aiFailText(reason: unknown, extra?: string): string {
  const base = tr.ai.fail[isAiFailReason(reason) ? reason : "unavailable"];
  return extra ? `${base} ${extra}` : base;
}
