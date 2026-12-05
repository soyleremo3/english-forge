import { createHash } from "node:crypto";
import type { ApCard, ApMcq } from "@/lib/ap/content";

// Doğrulama kaydının içerik özeti (AP_SPEC bölüm 9): öğe değişip yeniden doğrulanmadıysa test kırılır.
// Özet şemanın varsayılanları uygulanmış öğe üzerinden alınır; anahtarlar sıralanır.

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

export function itemHash(item: ApCard | ApMcq): string {
  return createHash("sha256").update(JSON.stringify(canonical(item))).digest("hex").slice(0, 32);
}
