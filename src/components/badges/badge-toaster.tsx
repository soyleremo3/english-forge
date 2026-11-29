"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { recentBadgesAction } from "@/app/(app)/badge-actions";
import { tr } from "@/i18n/tr";
import { BADGE_CHECK_EVENT } from "./badge-check";
import { markBadgesSeen, takeUnseenBadges } from "./seen";

const T = tr.badges;
const SHOW_MS = 6000;

// Yeni kazanılan rozet için küçük bildirim (SPEC 6). Her sayfa geçişinde son rozetler sorulur;
// görülmemiş olanlar üst üste gösterilir, gösterildiği an "görüldü" sayılır ve kendiliğinden kapanır.
export function BadgeToaster() {
  const pathname = usePathname();
  const [toasts, setToasts] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      recentBadgesAction()
        .then((keys) => {
          if (cancelled) return;
          const unseen = takeUnseenBadges(keys);
          if (unseen.length === 0) return;
          markBadgesSeen(unseen);
          setToasts((t) => [...t, ...unseen.filter((k) => !t.includes(k))]);
        })
        .catch(() => {
          // Bildirim yardımcı bir özellik: hata olursa sessizce geç.
        });
    };
    check();
    window.addEventListener(BADGE_CHECK_EVENT, check);
    return () => {
      cancelled = true;
      window.removeEventListener(BADGE_CHECK_EVENT, check);
    };
  }, [pathname]);

  const dismiss = (key: string) => setToasts((t) => t.filter((k) => k !== key));

  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex flex-col items-center gap-2 md:bottom-6 md:left-auto md:right-6 md:items-end">
      {toasts.map((key) => (
        <Toast key={key} badgeKey={key} onClose={() => dismiss(key)} />
      ))}
    </div>
  );
}

function Toast({ badgeKey, onClose }: { badgeKey: string; onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, SHOW_MS);
    return () => window.clearTimeout(t);
    // Zamanlayıcı bildirim başına bir kez kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="badge-toast"
      className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-accent/30 bg-surface px-4 py-3 shadow-lg"
      style={{ animation: "ef-toast-in 200ms ease-out" }}
    >
      <span aria-hidden="true" className="text-2xl">
        🏅
      </span>
      <span className="text-sm font-medium">{T.toast(T.names[badgeKey] ?? badgeKey)}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label={T.close}
        className="ml-1 min-h-8 min-w-8 rounded-lg text-muted hover:bg-surface-hover"
      >
        ×
      </button>
    </div>
  );
}
