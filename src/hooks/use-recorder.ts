"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickRecorderMime, RECORDER_BITS_PER_SECOND } from "@/lib/speaking/audio-format";

// Mikrofondan ses kaydı (SPEC 9.2): MediaRecorder; Chrome webm/opus, iPhone Safari mp4/aac. Süre sınırına gelince
// kayıt kendiliğinden durur. Hatalar Türkçe açıklamaya çevrilsin diye sınıflandırılır.

export type RecorderError = "insecure" | "denied" | "notFound" | "busy" | "unsupported" | "failed";

export type RecorderClip = { blob: Blob; seconds: number; url: string; autoStopped: boolean };

export type RecorderState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "recording"; elapsed: number }
  | { status: "error"; error: RecorderError };

export function classifyRecorderError(error: unknown): RecorderError {
  const name = error instanceof Error || (error && typeof error === "object" && "name" in error) ? String((error as { name: unknown }).name) : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return "notFound";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  if (name === "NotSupportedError" || name === "TypeError") return "unsupported";
  return "failed";
}

/** Tarayıcı kayıt yapabilir mi; yapamıyorsa sebep. */
export function recorderSupport(): RecorderError | null {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return "unsupported";
  return null;
}

type Options = {
  /** Kayıt başına en uzun süre (saniye) */
  limitSeconds: number;
  /** Kayıt bitince (elle ya da süre dolunca) */
  onClip: (clip: RecorderClip) => void;
  /** Kayıt başladığında (canlı transkript gibi yan işler için) */
  onStart?: () => void;
  /** Kayıt durduğunda */
  onStop?: () => void;
};

export function useRecorder({ limitSeconds, onClip, onStart, onStop }: Options) {
  const [state, setState] = useState<RecorderState>({ status: "idle" });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoRef = useRef(false);
  const callbacks = useRef({ onClip, onStart, onStop });
  useEffect(() => {
    callbacks.current = { onClip, onStart, onStop };
  });

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  useEffect(() => () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    cleanup();
  }, [cleanup]);

  const stop = useCallback((auto = false) => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    autoRef.current = auto;
    rec.stop();
  }, []);

  const start = useCallback(async () => {
    const unsupported = recorderSupport();
    if (unsupported) {
      setState({ status: "error", error: unsupported });
      return;
    }
    setState({ status: "starting" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickRecorderMime((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: RECORDER_BITS_PER_SECOND,
      });
      recorderRef.current = rec;
      chunksRef.current = [];
      autoRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const seconds = Math.min(limitSeconds, Math.max(1, Math.round((Date.now() - startRef.current) / 1000)));
        const type = rec.mimeType || mimeType || chunksRef.current[0]?.type || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        cleanup();
        setState({ status: "idle" });
        callbacks.current.onStop?.();
        callbacks.current.onClip({ blob, seconds, url: URL.createObjectURL(blob), autoStopped: autoRef.current });
      };
      startRef.current = Date.now();
      rec.start(1000);
      setState({ status: "recording", elapsed: 0 });
      callbacks.current.onStart?.();
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startRef.current) / 1000);
        if (elapsed >= limitSeconds) {
          setState({ status: "recording", elapsed: limitSeconds });
          stop(true);
          return;
        }
        setState({ status: "recording", elapsed });
      }, 250);
    } catch (error) {
      cleanup();
      setState({ status: "error", error: classifyRecorderError(error) });
    }
  }, [cleanup, limitSeconds, stop]);

  return { state, start, stop: () => stop(false) };
}
