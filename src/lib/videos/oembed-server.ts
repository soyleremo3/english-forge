import "server-only";
import { z } from "zod";
import { getOembedMock } from "@/lib/dev/oembed-mock";
import { LEARNED_LIMITS } from "./video";
import type { YouTubeRef } from "./youtube";

// Video başlığı YouTube oEmbed'den (SPEC 8.2): API anahtarı gerekmez. Yalnızca parseYouTubeUrl'in ürettiği
// kanonik adres gönderilir. Testlerde sahte mod (OEMBED_MOCK=1 / ef-oembed-mock) ağa çıkmaz.

const OEMBED = "https://www.youtube.com/oembed";
const TIMEOUT_MS = 5000;

const oembedSchema = z.object({ title: z.string().min(1) });

/** Sahte başlık (testler): videoda kimlik, listede liste kimliği. */
export function mockOembedTitle(ref: YouTubeRef): string {
  return ref.kind === "video" ? `Sahte video ${ref.videoId}` : `Sahte oynatma listesi ${ref.listId}`;
}

/** Başlığı getirir; ulaşılamazsa ya da video bulunamazsa null (kullanıcının yazdığı başlık kullanılır). */
export async function fetchYouTubeTitle(ref: YouTubeRef, opts: { mock?: boolean } = {}): Promise<string | null> {
  const mock = opts.mock ?? (await getOembedMock());
  if (mock) return mockOembedTitle(ref);
  try {
    const res = await fetch(`${OEMBED}?format=json&url=${encodeURIComponent(ref.url)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const parsed = oembedSchema.safeParse(await res.json());
    return parsed.success ? parsed.data.title.trim().slice(0, LEARNED_LIMITS.titleMax) : null;
  } catch {
    return null;
  }
}
