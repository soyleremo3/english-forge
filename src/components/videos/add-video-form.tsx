"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { addVideoAction } from "@/app/(app)/videos/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { parseYouTubeUrl } from "@/lib/videos/youtube";

const t = tr.videos.add;
const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";

/** Kendi YouTube bağlantını ekle (SPEC 8.2). Alanlar kontrolsüz; adres tarayıcıda ve sunucuda denetlenir. */
export function AddVideoForm() {
  const router = useRouter();
  const hydrated = useHydrated();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const url = String(data.get("url") ?? "");
    const title = String(data.get("title") ?? "").trim() || null;
    const local = parseYouTubeUrl(url);
    if (!local.ok) {
      setMessage({ ok: false, text: t.errors[local.error] });
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await addVideoAction({ url, title });
    setBusy(false);
    if (!res.ok) {
      setMessage({ ok: false, text: t.errors[res.error] });
      return;
    }
    form.current?.reset();
    setMessage({ ok: true, text: res.existed ? t.existed : t.added });
    router.push(`/videos/${res.id}`);
  };

  return (
    <section aria-labelledby="add-video-title" className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h2 id="add-video-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <form ref={form} onSubmit={submit} className="space-y-3" noValidate>
        <div className="space-y-1">
          <label htmlFor="video-url" className="text-sm font-medium">
            {t.url}
          </label>
          <input
            id="video-url"
            name="url"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://www.youtube.com/watch?v=…"
            className={inputClass}
            aria-describedby="video-url-hint"
          />
          <p id="video-url-hint" className="text-xs text-muted">
            {t.urlHint}
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor="video-title" className="text-sm font-medium">
            {t.titleLabel}
          </label>
          <input id="video-title" name="title" type="text" maxLength={300} className={inputClass} aria-describedby="video-title-hint" />
          <p id="video-title-hint" className="text-xs text-muted">
            {t.titleHint}
          </p>
        </div>
        <button
          type="submit"
          disabled={!hydrated || busy}
          className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {busy ? t.adding : t.submit}
        </button>
        {message && (
          <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
            {message.text}
          </p>
        )}
      </form>
    </section>
  );
}
