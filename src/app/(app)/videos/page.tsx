import Link from "next/link";
import { Suspense } from "react";
import { LibraryTabs } from "@/components/library/library-tabs";
import { AddVideoForm } from "@/components/videos/add-video-form";
import { DeleteVideoButton } from "@/components/videos/delete-video-button";
import { TopicSuggestions } from "@/components/videos/topic-suggestions";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { CEFR_OPTIONS } from "@/lib/settings";
import { filterHref, matchesFilter, parseVideoFilter, VIDEO_CATALOG, VIDEO_TOPICS, type VideoFilter } from "@/lib/videos/catalog";
import { loadTodayTopics } from "@/lib/videos/topics-server";
import { listVideos } from "@/lib/videos/videos-server";
import { openCatalogAction } from "./actions";

const t = tr.videos;

type Props = { searchParams: Promise<{ level?: string | string[]; topic?: string | string[] }> };

// Video ve konu kütüphanesi (SPEC 8.2): konu önerileri, bağlantı ekleme, videolarım, filtreli hazır liste.
export default function VideosPage(props: Props) {
  return (
    <section className="space-y-4">
      <LibraryTabs active="videos" />
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <VideosLoader {...props} />
      </Suspense>
    </section>
  );
}

const chip = "inline-flex min-h-11 items-center rounded-full border px-3 text-sm";

async function VideosLoader({ searchParams }: Props) {
  const filter = parseVideoFilter(await searchParams);
  const { supabase, userId, now } = await requireUser();
  const [videos, topics] = await Promise.all([listVideos(supabase, userId), loadTodayTopics(supabase, userId, now)]);
  const watchedKeys = new Set(videos.flatMap((v) => (v.catalog_key && v.watched_at ? [v.catalog_key] : [])));
  const catalog = VIDEO_CATALOG.filter((i) => matchesFilter(i, filter));
  const mine = videos.filter((v) => v.source === "user");

  return (
    <div className="space-y-6">
      <TopicSuggestions initial={topics} />

      <section aria-labelledby="my-videos-title" className="space-y-3">
        <h2 id="my-videos-title" className="text-lg font-semibold">
          {t.mine.title}
        </h2>
        {mine.length === 0 ? (
          <p className="text-muted">{t.mine.empty}</p>
        ) : (
          <ul className="space-y-2" data-testid="my-videos">
            {mine.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words" lang="en">
                    {v.title}
                  </p>
                  {v.watched_at && <p className="text-xs text-success">{t.mine.watched}</p>}
                </div>
                <Link
                  href={`/videos/${v.id}`}
                  className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:opacity-90"
                >
                  {t.mine.watch}
                </Link>
                <DeleteVideoButton id={v.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <AddVideoForm />

      <section aria-labelledby="catalog-title" className="space-y-3">
        <h2 id="catalog-title" className="text-lg font-semibold">
          {t.catalog.title}
        </h2>
        <Filters filter={filter} />
        {catalog.length === 0 ? (
          <p className="text-muted">{t.filters.empty}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="video-catalog">
            {catalog.map((item) => (
              <li key={item.key} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3" data-key={item.key}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words" lang="en">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted">
                    {item.type === "channel" ? t.catalog.channel : t.catalog.playlist} · {item.level} ·{" "}
                    {item.tags.map((tag) => t.filters.topics[tag]).join(", ")}
                  </p>
                  {watchedKeys.has(item.key) && <p className="text-xs text-success">{t.mine.watched}</p>}
                </div>
                <form action={openCatalogAction}>
                  <input type="hidden" name="key" value={item.key} />
                  <button
                    type="submit"
                    className="min-h-11 w-full rounded-xl border border-border px-4 text-sm font-medium hover:bg-surface-hover"
                  >
                    {t.catalog.watch}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Filters({ filter }: { filter: VideoFilter }) {
  const link = (next: VideoFilter, label: string, current: boolean) => (
    <Link
      href={filterHref(next)}
      aria-current={current ? "true" : undefined}
      className={`${chip} ${current ? "border-accent bg-accent text-white" : "border-border hover:bg-surface-hover"}`}
    >
      {label}
    </Link>
  );
  return (
    <div className="space-y-2" aria-label={t.filters.label} role="group">
      <div className="flex flex-wrap items-center gap-2" data-testid="level-filter">
        <span className="text-sm text-muted">{t.filters.level}:</span>
        {link({ ...filter, level: null }, t.filters.all, filter.level === null)}
        {CEFR_OPTIONS.filter((c) => VIDEO_CATALOG.some((i) => i.level === c)).map((c) => (
          <span key={c}>{link({ ...filter, level: c }, c, filter.level === c)}</span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2" data-testid="topic-filter">
        <span className="text-sm text-muted">{t.filters.topic}:</span>
        {link({ ...filter, topic: null }, t.filters.all, filter.topic === null)}
        {VIDEO_TOPICS.map((topic) => (
          <span key={topic}>{link({ ...filter, topic }, t.filters.topics[topic], filter.topic === topic)}</span>
        ))}
      </div>
    </div>
  );
}
