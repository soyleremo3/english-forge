"use client";

import { tr } from "@/i18n/tr";

const t = tr.ielts.speaking.notice;

/**
 * Ses ilk kez Gemini'ye gönderilmeden önce bir kerelik bilgi notu (SPEC 3, 9.2). Onaylanınca ayarlara yazılır,
 * bir daha gösterilmez. "Göndermeden kaydet" sesi göndermeden denemeyi kaydeder.
 */
export function SpeakingNotice({
  onAccept,
  onDecline,
  pending,
}: {
  onAccept: () => void;
  onDecline: () => void;
  pending: boolean;
}) {
  return (
    <section
      role="dialog"
      aria-labelledby="speaking-notice-title"
      className="space-y-3 rounded-2xl border-2 border-warning bg-warning/10 p-4"
      data-testid="speaking-notice"
    >
      <h2 id="speaking-notice-title" className="font-semibold">
        {t.title}
      </h2>
      <p className="text-sm leading-relaxed">{t.text}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onAccept}
          disabled={pending}
          className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {t.accept}
        </button>
        <button
          type="button"
          onClick={onDecline}
          disabled={pending}
          className="min-h-12 flex-1 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
        >
          {t.cancel}
        </button>
      </div>
    </section>
  );
}
