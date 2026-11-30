"use client";

import { useCallback, useEffect, useRef } from "react";
import { hasPendingMinute, interact, markReported, type ReadingTimer, setVisible, startTimer, tick } from "@/lib/reading/timer";

// Okuma süresi (SPEC 8.1): sekme görünürken ve son 60 sn'de etkileşim varken sayılır; her tam dakika
// sunucuya bildirilir. Sunucu aynı dakikayı iki kez saymaz (add_reading_minute, 55 sn kuralı).

const TICK_MS = 1000;

export function useReadingTimer(report: () => Promise<unknown>) {
  const timer = useRef<ReadingTimer | null>(null);
  const sending = useRef(false);
  const reportRef = useRef(report);

  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  useEffect(() => {
    timer.current = startTimer(Date.now(), document.visibilityState === "visible");
    const flush = () => {
      const t = timer.current;
      if (!t || sending.current || !hasPendingMinute(t)) return;
      sending.current = true;
      // Sonuç ne olursa olsun dakika "bildirildi" sayılır: sunucu reddettiyse (ör. başka sekme) tekrar denenmez.
      timer.current = markReported(t);
      void reportRef
        .current()
        .catch(() => undefined)
        .finally(() => {
          sending.current = false;
        });
    };
    const id = window.setInterval(() => {
      if (timer.current) timer.current = tick(timer.current, Date.now());
      flush();
    }, TICK_MS);
    const onVisibility = () => {
      if (timer.current) timer.current = setVisible(timer.current, document.visibilityState === "visible", Date.now());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  /** Dokunma, kaydırma, tuş, sayfa çevirme. */
  return useCallback(() => {
    if (timer.current) timer.current = interact(timer.current, Date.now());
  }, []);
}
