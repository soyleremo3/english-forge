"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";

// Yapay zekâ yokken yalnızca transkript (SPEC 9.2): tarayıcının konuşma tanıması (Web Speech API, en-US).
// Kayıtla aynı anda çalışır; desteklemeyen tarayıcıda supported=false (ekran bunu açıkça söyler).

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const subscribe = () => () => {};

export function useSpeechRecognition() {
  const supported = useSyncExternalStore(subscribe, () => getCtor() !== null, () => false);
  const [live, setLive] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");
  const activeRef = useRef(false);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    finalRef.current = "";
    setLive("");
    activeRef.current = true;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) finalRef.current = `${finalRef.current} ${r[0].transcript}`.trim();
        else interim += r[0].transcript;
      }
      setLive(`${finalRef.current} ${interim}`.trim());
    };
    rec.onerror = () => {};
    // Bazı tarayıcılar sessizlikte durur: kayıt sürüyorsa yeniden başlat.
    rec.onend = () => {
      if (activeRef.current) {
        try {
          rec.start();
        } catch {
          // zaten başlamış
        }
      }
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      activeRef.current = false;
    }
  }, []);

  /** Durdurur ve o ana kadarki transkripti döner. */
  const stop = useCallback((): string => {
    activeRef.current = false;
    try {
      recRef.current?.stop();
    } catch {
      // yok say
    }
    recRef.current = null;
    return (finalRef.current || live).trim();
  }, [live]);

  return { supported, live, start, stop };
}
