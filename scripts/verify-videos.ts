// data/videos.json'daki kanal ve oynatma listelerini YouTube'dan doğrular (SPEC 8.2). Ağa çıkar; yalnızca
// liste değiştiğinde elle çalıştırılır: npx tsx scripts/verify-videos.ts
// API anahtarı gerekmez: YouTube'un herkese açık RSS akışları kullanılır.
// - Kanal: feeds/videos.xml?channel_id=<id> 200 döner ve başlığı "channel" alanıyla aynı.
// - Oynatma listesi (kanalın UU… yükleme listesi dahil): feeds/videos.xml?playlist_id=<list> 200 döner ve
//   yazarı aynı kanal.
// Doğrulanamayan öğe listeden çıkarılmalı; betik hata koduyla biter.
import { readFileSync } from "node:fs";
import { catalogSchema } from "../src/lib/videos/catalog";

const FEED = "https://www.youtube.com/feeds/videos.xml";

function decode(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

async function feed(query: string): Promise<{ status: number; title: string | null; author: string | null }> {
  const res = await fetch(`${FEED}?${query}`, { signal: AbortSignal.timeout(15000) });
  const body = res.ok ? await res.text() : "";
  const title = /<title>([^<]*)<\/title>/.exec(body)?.[1];
  const author = /<author>\s*<name>([^<]*)<\/name>/.exec(body)?.[1];
  return { status: res.status, title: title ? decode(title) : null, author: author ? decode(author) : null };
}

async function main() {
  const catalog = catalogSchema.parse(JSON.parse(readFileSync("data/videos.json", "utf8")));
  let failed = 0;
  for (const item of catalog.items) {
    const ch = await feed(`channel_id=${encodeURIComponent(item.channelId)}`);
    const pl = await feed(`playlist_id=${encodeURIComponent(item.list)}`);
    const ok = ch.status === 200 && ch.title === item.channel && pl.status === 200 && pl.author === item.channel;
    if (!ok) failed++;
    console.log(`${ok ? "✓" : "✗"} ${item.key}: kanal ${ch.status} "${ch.title ?? ""}", liste ${pl.status} "${pl.title ?? ""}"`);
  }
  if (failed > 0) {
    console.error(`${failed} öğe doğrulanamadı; listeden çıkar.`);
    process.exit(1);
  }
  console.log(`${catalog.items.length} öğenin hepsi doğrulandı.`);
}

void main();
