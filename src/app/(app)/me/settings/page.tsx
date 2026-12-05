import Link from "next/link";
import { Suspense } from "react";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { aiCallsToday, aiDailyLimit, lastAiFailureToday } from "@/lib/ai-budget";
import { loadSettings } from "@/lib/study-days";
import { formatClock } from "@/lib/time";
import { SettingsForm } from "./settings-form";

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <Link href="/me" className="text-sm text-accent hover:underline">
        ← {tr.settings.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.settings.title}</h1>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <SettingsLoader />
      </Suspense>
    </div>
  );
}

async function SettingsLoader() {
  const { supabase, userId, now } = await requireUser();
  const [settings, used, lastFailure] = await Promise.all([
    loadSettings(supabase, userId),
    aiCallsToday(supabase, userId, now),
    lastAiFailureToday(supabase, userId, now),
  ]);
  const lastFailureText = lastFailure
    ? tr.ai.lastFailure(tr.ai.attemptReason[lastFailure.reason] ?? lastFailure.reason, formatClock(new Date(lastFailure.at)))
    : null;
  return (
    <div className="space-y-6">
      <SettingsForm initial={settings} aiUsage={{ used, limit: aiDailyLimit(), lastFailure: lastFailureText }} />
      <section aria-labelledby="settings-more" className="space-y-2">
        <h2 id="settings-more" className="text-lg font-semibold">
          {tr.settings.more}
        </h2>
        <Link
          href="/placement"
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
        >
          <span>
            <span className="block font-medium">{tr.settings.placement}</span>
            <span className="block text-sm text-muted">{tr.settings.placementHint}</span>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
        <a
          href="/me/export"
          download
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
        >
          <span>
            <span className="block font-medium">{tr.settings.exportData}</span>
            <span className="block text-sm text-muted">{tr.settings.exportDataHint}</span>
          </span>
          <span aria-hidden="true">↓</span>
        </a>
      </section>
    </div>
  );
}
