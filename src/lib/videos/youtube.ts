// YouTube adres kuralları (SPEC 8.2). Saf fonksiyonlar; ağa çıkmaz.
// - Yalnızca youtube.com (www., m. dahil) ve youtu.be kabul edilir.
// - Oynatıcı yalnızca youtube-nocookie.com; adreste her zaman playsinline=1 ve rel=0.
// - Konu önerilerinin arama bağlantısını kod üretir (yapay zekâ adres yazmaz).

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export const LIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const SHORT_HOST = "youtu.be";

export const URL_MAX = 500;

export type YouTubeRef =
  | { kind: "video"; videoId: string; listId: null; url: string }
  | { kind: "playlist"; videoId: null; listId: string; url: string };

export type YouTubeParseError = "empty" | "invalid" | "not_youtube" | "unsupported";

export type YouTubeParseResult = { ok: true; ref: YouTubeRef } | { ok: false; error: YouTubeParseError };

function video(videoId: string): YouTubeParseResult {
  return VIDEO_ID_RE.test(videoId)
    ? { ok: true, ref: { kind: "video", videoId, listId: null, url: `https://www.youtube.com/watch?v=${videoId}` } }
    : { ok: false, error: "unsupported" };
}

function playlist(listId: string): YouTubeParseResult {
  return LIST_ID_RE.test(listId)
    ? { ok: true, ref: { kind: "playlist", videoId: null, listId, url: playlistUrl(listId) } }
    : { ok: false, error: "unsupported" };
}

export function playlistUrl(listId: string): string {
  return `https://www.youtube.com/playlist?list=${listId}`;
}

/**
 * Kullanıcının yapıştırdığı bağlantıyı çözer. Şema yazılmamışsa https varsayılır.
 * Yalnızca http/https; kullanıcı adı/şifre ya da port içeren adres reddedilir.
 */
export function parseYouTubeUrl(raw: string): YouTubeParseResult {
  const text = raw.trim();
  if (!text) return { ok: false, error: "empty" };
  if (text.length > URL_MAX) return { ok: false, error: "invalid" };
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { ok: false, error: "invalid" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, error: "not_youtube" };
  if (u.username || u.password || u.port) return { ok: false, error: "not_youtube" };
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === SHORT_HOST) {
    return parts.length === 1 ? video(parts[0]) : { ok: false, error: "unsupported" };
  }
  if (!YOUTUBE_HOSTS.has(host)) return { ok: false, error: "not_youtube" };

  const v = u.searchParams.get("v");
  const list = u.searchParams.get("list");
  if (parts[0] === "watch" && parts.length === 1) {
    if (v) return video(v);
    if (list) return playlist(list);
    return { ok: false, error: "unsupported" };
  }
  if (parts[0] === "playlist" && parts.length === 1 && list) return playlist(list);
  if ((parts[0] === "shorts" || parts[0] === "live" || parts[0] === "embed") && parts.length === 2) {
    if (parts[0] === "embed" && parts[1] === "videoseries" && list) return playlist(list);
    return video(parts[1]);
  }
  return { ok: false, error: "unsupported" };
}

const NOCOOKIE = "https://www.youtube-nocookie.com/embed";

/**
 * Gömülü oynatıcı adresi: yalnızca youtube-nocookie.com. playsinline=1 (iPhone tam ekrana atlamasın), rel=0.
 * iframe ayrıca referrerpolicy="strict-origin-when-cross-origin" taşımalı (EMBED_REFERRER_POLICY); referrer
 * gitmezse YouTube "Error 153" verir.
 */
export function embedUrl(ref: { kind: "video" | "playlist"; videoId?: string | null; listId?: string | null }): string {
  const params = new URLSearchParams({ playsinline: "1", rel: "0" });
  if (ref.kind === "video") {
    if (!ref.videoId || !VIDEO_ID_RE.test(ref.videoId)) throw new Error("Geçersiz video kimliği");
    return `${NOCOOKIE}/${ref.videoId}?${params}`;
  }
  if (!ref.listId || !LIST_ID_RE.test(ref.listId)) throw new Error("Geçersiz oynatma listesi kimliği");
  params.set("list", ref.listId);
  return `${NOCOOKIE}/videoseries?${params}`;
}

export const EMBED_REFERRER_POLICY = "strict-origin-when-cross-origin" as const;

/** YouTube arama bağlantısı (konu önerileri). İfade kodla kodlanır; yapay zekâ adres üretmez. */
export function searchUrl(query: string): string {
  const q = query.trim().replace(/\s+/g, " ").slice(0, 120);
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q).replace(/%20/g, "+")}`;
}
