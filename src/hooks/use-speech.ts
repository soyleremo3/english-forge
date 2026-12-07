"use client";

import { useCallback, useSyncExternalStore } from "react";

// Telaffuz: tarayıcının ücretsiz speechSynthesis özelliği (SPEC 5.1, Almanca DE_SPEC 8). Desteklenmiyorsa supported=false.

const subscribe = () => () => {};
const getSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;
const getServerSupported = () => false;

export function useSpeech(lang: string) {
  const supported = useSyncExternalStore(subscribe, getSupported, getServerSupported);

  /**
   * Metni okur. Yedek ses aynı dil önekinden seçilir (en-US yoksa başka bir en-*; de-DE yoksa de-*).
   * Cihazın ses listesi yüklenmiş ama o dilde hiç ses yoksa false döner (ekran Türkçe uyarı gösterir).
   */
  const speak = useCallback(
    (text: string): boolean => {
      if (!supported || !text) return false;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.95;
      const prefix = lang.slice(0, 2).toLowerCase();
      const voices = synth.getVoices();
      const voice =
        voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(prefix));
      if (voice) utterance.voice = voice;
      synth.speak(utterance);
      return voices.length === 0 || voice !== undefined;
    },
    [lang, supported],
  );

  return { supported, speak };
}
