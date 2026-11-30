import { describe, expect, it } from "vitest";
import raw from "../../../data/videos.json";
import { catalogSchema, filterHref, matchesFilter, parseVideoFilter, VIDEO_CATALOG } from "./catalog";
import { embedUrl } from "./youtube";

describe("hazır video listesi (data/videos.json, SPEC 8.2)", () => {
  it("şemaya uyar, anahtarlar tekil", () => {
    const parsed = catalogSchema.parse(raw);
    const keys = parsed.items.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("SPEC'teki kanallar listede", () => {
    const channels = new Set(VIDEO_CATALOG.map((i) => i.channel));
    for (const c of ["BBC Learning English", "TED-Ed", "CS50", "3Blue1Brown", "Kurzgesagt – In a Nutshell"]) {
      expect(channels.has(c)).toBe(true);
    }
    expect(VIDEO_CATALOG.some((i) => i.key === "bbc-6-minute-english" && i.type === "playlist")).toBe(true);
  });

  it("yalnızca youtube.com adresleri; her öğe nocookie ile gömülebilir", () => {
    for (const item of VIDEO_CATALOG) {
      expect(new URL(item.url).hostname).toBe("www.youtube.com");
      expect(embedUrl({ kind: "playlist", listId: item.list })).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/videoseries\?/);
    }
  });

  it("kanal öğesinin listesi kanalın yükleme listesi (UU…)", () => {
    const bad = { ...VIDEO_CATALOG.find((i) => i.type === "channel")!, list: "UUxxxxxxxxxxxxxxxxxxxxxx" };
    expect(catalogSchema.safeParse({ verifiedAt: "2026-12-01", note: "", items: [bad] }).success).toBe(false);
  });
});

describe("seviye ve konu filtresi", () => {
  it("URL parametreleri; geçersiz değer yok sayılır", () => {
    expect(parseVideoFilter({ level: "B1", topic: "ai" })).toEqual({ level: "B1", topic: "ai" });
    expect(parseVideoFilter({ level: "Z9", topic: ["math", "ai"] })).toEqual({ level: null, topic: "math" });
    expect(parseVideoFilter({})).toEqual({ level: null, topic: null });
  });

  it("eşleşme", () => {
    const item = { level: "B2", tags: ["ai", "math"] };
    expect(matchesFilter(item, { level: null, topic: null })).toBe(true);
    expect(matchesFilter(item, { level: "B2", topic: "ai" })).toBe(true);
    expect(matchesFilter(item, { level: "B1", topic: null })).toBe(false);
    expect(matchesFilter(item, { level: null, topic: "english" })).toBe(false);
  });

  it("filtre adresi", () => {
    expect(filterHref({ level: null, topic: null })).toBe("/videos");
    expect(filterHref({ level: "B1", topic: "ai" })).toBe("/videos?level=B1&topic=ai");
  });
});
