"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

// Listening metnini tarayıcının speechSynthesis'iyle okur (SPEC 9.4). Cümle cümle kuyruk: iOS Safari uzun metni
// yarıda kesiyor. Duraklatma = o anki cümlede durup kaldığı yerden devam (pause() iOS'ta güvenilir değil).
// İki konuşmacılı metinde mümkünse iki farklı İngilizce ses kullanılır.

export type SpeechLine = { speaker: string; text: string };
type Segment = { speaker: string; text: string };

/** Satırları cümlelere böler (saf, testli). */
export function toSegments(lines: readonly SpeechLine[]): Segment[] {
  return lines.flatMap((l) =>
    l.text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s !== "")
      .map((text) => ({ speaker: l.speaker, text })),
  );
}

const subscribe = () => () => {};

export type QueueStatus = "idle" | "playing" | "paused" | "ended";

export function useSpeechQueue(lines: readonly SpeechLine[], lang = "en-GB") {
  const supported = useSyncExternalStore(subscribe, () => typeof window !== "undefined" && "speechSynthesis" in window, () => false);
  const [status, setStatus] = useState<QueueStatus>("idle");
  const [position, setPosition] = useState(0);
  const all = useMemo(() => toSegments(lines), [lines]);
  const segments = useRef<Segment[]>(all);
  const indexRef = useRef(0);
  const activeRef = useRef(false);

  useEffect(() => {
    segments.current = all;
  }, [all]);

  useEffect(
    () => () => {
      activeRef.current = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    [],
  );

  const voiceFor = useCallback(
    (speaker: string): SpeechSynthesisVoice | undefined => {
      const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
      const preferred = voices.filter((v) => v.lang === lang);
      const pool = preferred.length >= 2 ? preferred : voices;
      if (pool.length === 0) return undefined;
      return speaker === "B" && pool.length > 1 ? pool[1] : pool[0];
    },
    [lang],
  );

  /** Kuyruğu indexRef'teki cümleden başlatır; her cümle bitince sıradakine geçer. */
  const speakNext = useCallback(() => {
    const step = () => {
      if (!activeRef.current) return;
      const seg = segments.current[indexRef.current];
      if (!seg) {
        activeRef.current = false;
        setStatus("ended");
        return;
      }
      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = lang;
      u.rate = 0.95;
      const voice = voiceFor(seg.speaker);
      if (voice) u.voice = voice;
      const advance = () => {
        if (!activeRef.current) return;
        indexRef.current += 1;
        setPosition(indexRef.current);
        step();
      };
      u.onend = advance;
      u.onerror = advance;
      window.speechSynthesis.speak(u);
    };
    step();
  }, [lang, voiceFor]);

  const play = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    if (status === "ended" || status === "idle") {
      indexRef.current = status === "ended" ? 0 : indexRef.current;
      setPosition(indexRef.current);
    }
    activeRef.current = true;
    setStatus("playing");
    speakNext();
  }, [speakNext, status, supported]);

  const pause = useCallback(() => {
    activeRef.current = false;
    window.speechSynthesis.cancel();
    setStatus("paused");
  }, []);

  const restart = useCallback(() => {
    activeRef.current = false;
    window.speechSynthesis.cancel();
    indexRef.current = 0;
    setPosition(0);
    activeRef.current = true;
    setStatus("playing");
    speakNext();
  }, [speakNext]);

  return { supported, status, position, total: all.length, play, pause, restart };
}
