"use client";

import { useState } from "react";
import { useSpeech } from "@/hooks/use-speech";
import { tr } from "@/i18n/tr";

// Almanca telaffuz düğmesi (DE_SPEC 8): de-DE; cihazda Almanca ses yoksa Türkçe uyarı.

export function SpeakButton({ text }: { text: string }) {
  const { supported, speak } = useSpeech("de-DE");
  const [noVoice, setNoVoice] = useState(false);
  if (!supported) return null;
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setNoVoice(!speak(text));
        }}
        className="rounded-full border border-border px-3 py-1 text-sm hover:bg-surface-hover"
        aria-label={tr.german.card.listen}
      >
        {tr.german.card.listen}
      </button>
      {noVoice && (
        <span role="status" className="max-w-xs text-center text-xs text-warning">
          {tr.german.card.noVoice}
        </span>
      )}
    </span>
  );
}
