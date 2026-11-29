"use client";

import { useEffect } from "react";

export const BADGE_CHECK_EVENT = "ef-badges-check";

/**
 * Rozetleri yazan sayfa (Bugün, Ben) çizildikten sonra bildirim bileşenine "yeniden sor" sinyali verir.
 * Sayfa akışla (Suspense) geldiği için yalnızca sayfa geçişinde sormak yeni rozeti kaçırabilir.
 */
export function BadgeCheck({ token }: { token: string }) {
  useEffect(() => {
    window.dispatchEvent(new Event(BADGE_CHECK_EVENT));
  }, [token]);
  return null;
}
