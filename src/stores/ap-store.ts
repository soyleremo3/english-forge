"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ClientMcq } from "@/app/(app)/ap/actions";
import type { PracticeSession } from "@/lib/ap/session";

// AP pratik oturumu localStorage'da tutulur (docs/AP_SPEC.md 5): sayfa yenilense de kaldığın yerden devam edersin.

export type ApPracticeState = {
  questions: ClientMcq[];
  session: PracticeSession;
  /** Ana tur sunucuya bildirildi mi (oturum bitişi) */
  finished: boolean;
  /** Bu soru için seçilen ama henüz kontrol edilmemiş şık */
  selected: number | null;
};

type Store = {
  current: ApPracticeState | null;
  set: (state: ApPracticeState | null) => void;
};

export const useApPracticeStore = create<Store>()(
  persist(
    (set) => ({
      current: null,
      set: (current) => set({ current }),
    }),
    { name: "ef-ap-practice", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
