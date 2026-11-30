"use client";

import { useState, useTransition } from "react";
import { suggestTopicsAction } from "@/app/(app)/videos/actions";
import { tr } from "@/i18n/tr";
import type { TopicsState } from "@/lib/videos/topics-server";

const t = tr.videos.topics;

/**
 * "Bu hafta çalışman gereken 3 konu" (SPEC 8.2). Düğmeyle üretilir, günde bir kez (sunucuda önbellek).
 * Bağlantılar yalnızca YouTube arama sayfası; adresi kod üretir.
 */
export function TopicSuggestions({ initial }: { initial: TopicsState }) {
  const [state, setState] = useState<TopicsState>(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <section aria-labelledby="topics-title" className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="topic-suggestions">
      <h2 id="topics-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <p className="text-sm text-muted">{t.intro}</p>
      {state ? (
        <>
          <ol className="space-y-2">
            {state.topics.map((topic) => (
              <li key={topic.query} className="rounded-xl bg-surface-hover p-3">
                <p className="font-medium break-words">{topic.title}</p>
                {topic.reason && <p className="text-sm text-muted">{topic.reason}</p>}
                <a
                  href={topic.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex min-h-11 items-center break-all text-sm text-accent underline"
                  data-testid="topic-search-link"
                >
                  {t.search(topic.query)}
                </a>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">{state.origin === "ai" ? t.fromAi : t.fromFallback}</p>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await suggestTopicsAction();
              setFailed(res === null);
              if (res) setState(res);
            })
          }
          className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? t.loading : t.button}
        </button>
      )}
      {failed && (
        <p role="alert" className="text-sm text-danger">
          {t.failed}
        </p>
      )}
    </section>
  );
}
