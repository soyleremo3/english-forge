"use client";

import type React from "react";
import { useEffect, useState } from "react";

// Kapatılabilir kart: kapatma bilgisi tarayıcıda (localStorage) `storageKey` ile tutulur.
export function Dismissible({
  storageKey,
  label,
  children,
}: {
  storageKey: string;
  label: string;
  children: React.ReactNode;
}) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      // localStorage yalnızca tarayıcıda okunur.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem(storageKey) === "1") setHidden(true);
    } catch {
      // localStorage kapalı: kart görünür kalır.
    }
  }, [storageKey]);

  if (hidden) return null;
  return (
    <div className="relative">
      {children}
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          try {
            window.localStorage.setItem(storageKey, "1");
          } catch {
            // yok say
          }
          setHidden(true);
        }}
        className="absolute top-3 right-3 min-h-9 min-w-9 rounded-lg text-lg text-muted hover:bg-surface-hover"
      >
        ×
      </button>
    </div>
  );
}
