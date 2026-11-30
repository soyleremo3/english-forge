import { describe, expect, it } from "vitest";
import { EMBED_REFERRER_POLICY, embedUrl, parseYouTubeUrl, searchUrl } from "./youtube";

const ID = "dQw4w9WgXcQ";
const LIST = "PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt";

describe("parseYouTubeUrl (SPEC 8.2)", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://WWW.YouTube.com/watch?v=${ID}&list=${LIST}`,
  ])("video kabul: %s", (url) => {
    const r = parseYouTubeUrl(url);
    expect(r).toEqual({ ok: true, ref: { kind: "video", videoId: ID, listId: null, url: `https://www.youtube.com/watch?v=${ID}` } });
  });

  it.each([`https://www.youtube.com/playlist?list=${LIST}`, `https://youtube.com/watch?list=${LIST}`])("oynatma listesi kabul: %s", (url) => {
    const r = parseYouTubeUrl(url);
    expect(r.ok && r.ref).toEqual({ kind: "playlist", videoId: null, listId: LIST, url: `https://www.youtube.com/playlist?list=${LIST}` });
  });

  it.each([
    ["https://vimeo.com/123456", "not_youtube"],
    [`https://youtube.com.evil.com/watch?v=${ID}`, "not_youtube"],
    [`https://evil.com/youtube.com/watch?v=${ID}`, "not_youtube"],
    [`https://notyoutube.com/watch?v=${ID}`, "not_youtube"],
    [`https://www.youtube-nocookie.com/embed/${ID}`, "not_youtube"],
    [`https://user:pw@www.youtube.com/watch?v=${ID}`, "not_youtube"],
    [`https://www.youtube.com:8443/watch?v=${ID}`, "not_youtube"],
    ["javascript:alert(1)", "not_youtube"],
    [`ftp://youtube.com/watch?v=${ID}`, "not_youtube"],
    ["https://www.youtube.com/watch?v=short", "unsupported"],
    ["https://www.youtube.com/@bbclearningenglish", "unsupported"],
    ["https://www.youtube.com/", "unsupported"],
    [`https://youtu.be/${ID}/extra`, "unsupported"],
    ["   ", "empty"],
    ["http://", "invalid"],
  ])("ret: %s → %s", (url, error) => {
    expect(parseYouTubeUrl(url)).toEqual({ ok: false, error });
  });

  it("çok uzun adres reddedilir", () => {
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&x=${"a".repeat(600)}`)).toEqual({ ok: false, error: "invalid" });
  });
});

describe("embedUrl: youtube-nocookie + playsinline (Error 153 / iPhone)", () => {
  it("video", () => {
    const u = new URL(embedUrl({ kind: "video", videoId: ID }));
    expect(u.origin).toBe("https://www.youtube-nocookie.com");
    expect(u.pathname).toBe(`/embed/${ID}`);
    expect(u.searchParams.get("playsinline")).toBe("1");
    expect(u.searchParams.get("rel")).toBe("0");
  });

  it("oynatma listesi", () => {
    const u = new URL(embedUrl({ kind: "playlist", listId: LIST }));
    expect(u.origin).toBe("https://www.youtube-nocookie.com");
    expect(u.pathname).toBe("/embed/videoseries");
    expect(u.searchParams.get("list")).toBe(LIST);
    expect(u.searchParams.get("playsinline")).toBe("1");
  });

  it("geçersiz kimlik adrese girmez", () => {
    expect(() => embedUrl({ kind: "video", videoId: "x\"><script>" })).toThrow();
    expect(() => embedUrl({ kind: "playlist", listId: null })).toThrow();
  });

  it("referrer politikası strict-origin-when-cross-origin (no-referrer değil)", () => {
    expect(EMBED_REFERRER_POLICY).toBe("strict-origin-when-cross-origin");
  });
});

describe("searchUrl", () => {
  it("arama bağlantısını kod üretir, ifade kodlanır", () => {
    expect(searchUrl("english articles a an the")).toBe("https://www.youtube.com/results?search_query=english+articles+a+an+the");
    const u = new URL(searchUrl("a&b=c #x"));
    expect(u.origin + u.pathname).toBe("https://www.youtube.com/results");
    expect(u.searchParams.get("search_query")).toBe("a&b=c #x");
    expect([...u.searchParams.keys()]).toEqual(["search_query"]);
  });
});
