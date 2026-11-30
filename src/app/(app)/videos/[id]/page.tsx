import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LearnedForm } from "@/components/videos/learned-form";
import { VideoPlayer } from "@/components/videos/video-player";
import { VideoWordAdd } from "@/components/videos/video-word-add";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadSettings } from "@/lib/study-days";
import { getVideo, storedFeedback } from "@/lib/videos/videos-server";

const t = tr.videos.watch;

type Props = { params: Promise<{ id: string }> };

// Video izleme (SPEC 8.2): youtube-nocookie oynatıcı, "Ne öğrendin?", videodan kelime ekleme.
export default function VideoWatchPage(props: Props) {
  return (
    <section className="space-y-4">
      <Link href="/videos" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <WatchLoader {...props} />
      </Suspense>
    </section>
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function WatchLoader({ params }: Props) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const [video, settings] = await Promise.all([getVideo(supabase, userId, id), loadSettings(supabase, userId)]);
  if (!video) notFound();
  const kind = video.kind === "playlist" ? "playlist" : "video";

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold break-words" lang="en">
        {video.title}
      </h1>
      <VideoPlayer kind={kind} videoId={video.youtube_id} listId={video.list_id} title={video.title} />
      <p className="flex flex-wrap gap-x-3 text-sm text-muted">
        {video.level && <span>{t.level(video.level)}</span>}
        <a href={video.url} target="_blank" rel="noopener noreferrer" className="text-accent underline">
          {t.openYouTube}
        </a>
      </p>
      <LearnedForm
        videoId={video.id}
        previous={video.summary ? { text: video.summary, feedback: storedFeedback(video) } : null}
      />
      <VideoWordAdd accent={settings.tts_accent} />
    </div>
  );
}
