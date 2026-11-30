import { tr } from "@/i18n/tr";
import { EMBED_REFERRER_POLICY, embedUrl } from "@/lib/videos/youtube";

/**
 * Gömülü YouTube oynatıcı (SPEC 8.2): yalnızca youtube-nocookie.com, playsinline=1.
 * referrerpolicy şart: referrer gitmezse YouTube "Error 153" verir.
 */
export function VideoPlayer({
  kind,
  videoId,
  listId,
  title,
}: {
  kind: "video" | "playlist";
  videoId: string | null;
  listId: string | null;
  title: string;
}) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
      <iframe
        src={embedUrl({ kind, videoId, listId })}
        title={tr.videos.watch.player(title)}
        className="absolute inset-0 h-full w-full"
        referrerPolicy={EMBED_REFERRER_POLICY}
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        data-testid="video-player"
      />
    </div>
  );
}
