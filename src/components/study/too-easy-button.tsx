"use client";

import { tr } from "@/i18n/tr";

/** "Çok kolay, bir daha sorma" düğmesi (SPEC 5.2b): tekrar, grup sınavı ve günlük testte aynı görünüm. */
export function TooEasyButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="too-easy"
      className="min-h-10 w-full rounded-xl border border-border px-3 text-sm text-muted hover:bg-surface-hover hover:text-foreground disabled:opacity-50 sm:w-auto"
    >
      {tr.tooEasy.button}
    </button>
  );
}
