import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Sayfa hidrasyonu bitti mi? Sunucu çiziminde ve hidrasyondan önce false.
 *
 * Neden: onSubmit + preventDefault ile çalışan formlar hidrasyondan önce gönderilirse tarayıcı formu kendisi
 * gönderir (GET, sayfa yenilenir, yazılan metin ve sonuç kaybolur). Yavaş ağda telefonda (iPhone Safari dahil)
 * gerçekten olabilir. Gönder düğmesi hidrasyona kadar devre dışı tutulur; varsayılan düğme devre dışıyken
 * Enter ile örtük gönderim de olmaz. Alanlar kontrolsüz olduğu için yazılan metin korunur.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
