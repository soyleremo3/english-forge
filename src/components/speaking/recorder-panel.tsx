"use client";

import { type RecorderClip, type RecorderError, useRecorder } from "@/hooks/use-recorder";
import { tr } from "@/i18n/tr";
import { formatClock } from "@/lib/ielts/tasks";

const t = tr.ielts.speaking;

export function recorderErrorText(error: RecorderError): string {
  return t.errors[error];
}

/**
 * Tek kayıt düğmesi + kalan süre (SPEC 9.2). Süre dolunca kayıt kendiliğinden durur. Hata olursa Türkçe açıklama.
 */
export function RecorderPanel({
  limitSeconds,
  onClip,
  onStart,
  onStop,
  disabled,
}: {
  limitSeconds: number;
  onClip: (clip: RecorderClip) => void;
  onStart?: () => void;
  onStop?: () => void;
  disabled?: boolean;
}) {
  const { state, start, stop } = useRecorder({ limitSeconds, onClip, onStart, onStop });
  const recording = state.status === "recording";
  const left = recording ? limitSeconds - state.elapsed : limitSeconds;

  return (
    <div className="space-y-3" data-testid="recorder">
      <div className="flex flex-wrap items-center gap-3">
        {recording ? (
          <button
            type="button"
            onClick={stop}
            className="min-h-12 flex-1 rounded-xl bg-danger px-4 font-semibold text-white hover:opacity-90"
          >
            {t.stop}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={disabled || state.status === "starting"}
            className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {t.record}
          </button>
        )}
        <p className="min-w-24 text-right tabular-nums" aria-live="off">
          <span className="block text-xs text-muted">{t.left}</span>
          <span className="text-xl font-semibold" data-testid="recorder-left">
            {formatClock(left)}
          </span>
        </p>
      </div>
      {recording && (
        <p role="status" className="flex items-center gap-2 text-sm text-danger" data-testid="recording">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-danger motion-safe:animate-pulse" />
          {t.recording}
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm" data-testid="recorder-error">
          {recorderErrorText(state.error)}
        </p>
      )}
    </div>
  );
}
