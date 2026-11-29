"use server";

import { requireUser } from "@/lib/auth/current-user";
import { loadRecentBadges } from "@/lib/gamification-server";

/** Son 30 günde kazanılan rozet anahtarları (rozet bildirimi için). */
export async function recentBadgesAction(): Promise<string[]> {
  const { supabase, userId, now } = await requireUser();
  return (await loadRecentBadges(supabase, userId, now)).map((b) => b.key);
}
