import { z } from "zod";
import raw from "../../../data/videos.json";
import { CEFR_OPTIONS } from "@/lib/settings";
import { LIST_ID_RE, playlistUrl } from "./youtube";

// Hazır video listesi (SPEC 8.2): data/videos.json. Kanal ve oynatma listeleri, seviye ve konu etiketiyle.
// Kanallar yüklemeler listesiyle (UU…) gömülür. Liste scripts/verify-videos.ts ile YouTube'dan doğrulanır.

export const VIDEO_TOPICS = ["english", "science", "math", "cs", "ai", "software"] as const;
export type VideoTopic = (typeof VIDEO_TOPICS)[number];

const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;

export const catalogItemSchema = z
  .object({
    key: z.string().regex(/^[a-z0-9-]{2,80}$/),
    type: z.enum(["channel", "playlist"]),
    title: z.string().min(1).max(300),
    channel: z.string().min(1).max(200),
    channelId: z.string().regex(CHANNEL_ID_RE),
    url: z.string().url(),
    list: z.string().regex(LIST_ID_RE),
    level: z.enum(CEFR_OPTIONS),
    tags: z.array(z.enum(VIDEO_TOPICS)).min(1),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.type === "channel") {
      if (item.list !== `UU${item.channelId.slice(2)}`) ctx.addIssue({ code: "custom", message: "Kanal listesi UU… olmalı" });
      if (item.url !== `https://www.youtube.com/channel/${item.channelId}`) ctx.addIssue({ code: "custom", message: "Kanal adresi" });
    } else if (item.url !== playlistUrl(item.list)) {
      ctx.addIssue({ code: "custom", message: "Oynatma listesi adresi" });
    }
  });

export type CatalogItem = z.infer<typeof catalogItemSchema>;

export const catalogSchema = z.object({
  verifiedAt: z.iso.date(),
  note: z.string(),
  items: z.array(catalogItemSchema).min(1),
});

export const VIDEO_CATALOG: readonly CatalogItem[] = catalogSchema.parse(raw).items;

export function findCatalogItem(key: string): CatalogItem | undefined {
  return VIDEO_CATALOG.find((i) => i.key === key);
}

export type VideoFilter = { level: (typeof CEFR_OPTIONS)[number] | null; topic: VideoTopic | null };

/** URL parametrelerinden filtre; geçersiz değer yok sayılır. */
export function parseVideoFilter(params: { level?: string | string[]; topic?: string | string[] }): VideoFilter {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const level = one(params.level);
  const topic = one(params.topic);
  return {
    level: (CEFR_OPTIONS as readonly string[]).includes(level ?? "") ? (level as VideoFilter["level"]) : null,
    topic: (VIDEO_TOPICS as readonly string[]).includes(topic ?? "") ? (topic as VideoTopic) : null,
  };
}

export function matchesFilter(item: { level: string | null; tags: readonly string[] }, filter: VideoFilter): boolean {
  if (filter.level && item.level !== filter.level) return false;
  if (filter.topic && !item.tags.includes(filter.topic)) return false;
  return true;
}

/** Filtre değişince oluşan adres (/videos?level=B1&topic=ai). */
export function filterHref(filter: VideoFilter): string {
  const p = new URLSearchParams();
  if (filter.level) p.set("level", filter.level);
  if (filter.topic) p.set("topic", filter.topic);
  const q = p.toString();
  return q ? `/videos?${q}` : "/videos";
}
