import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Vercel Cron isteği mi? Vercel, CRON_SECRET tanımlıysa her cron çağrısına
 * `Authorization: Bearer <CRON_SECRET>` ekler. Secret boşsa hiçbir istek kabul edilmez.
 * Karşılaştırma sabit sürelidir (özetler üzerinden, uzunluk sızmaz).
 */
export function isCronAuthorized(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret || !header) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
