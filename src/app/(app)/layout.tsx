import type React from "react";
import { Suspense } from "react";
import { BadgeToaster } from "@/components/badges/badge-toaster";
import { DictionaryProvider } from "@/components/dictionary/dictionary-provider";
import { AppNav, AppNavView } from "@/components/nav/app-nav";

// Giriş gerektiren bütün sayfalar bu grupta. Erişim kontrolü src/proxy.ts'de.
// DictionaryProvider: her yerde sözlük için tek kart (SPEC 5.10).
export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <DictionaryProvider>
      <Suspense fallback={<AppNavView pathname={null} />}>
        <AppNav />
      </Suspense>
      <div className="md:pl-56">
        <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] md:px-10 md:pt-10 md:pb-10">
          {children}
        </main>
      </div>
      <Suspense fallback={null}>
        <BadgeToaster />
      </Suspense>
    </DictionaryProvider>
  );
}
