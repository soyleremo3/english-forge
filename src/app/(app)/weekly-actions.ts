"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/current-user";
import { loadWeeklySuggestion } from "@/lib/gamification-server";
import { loadToday, saveSettings } from "@/lib/study-days";
import { weekStart } from "@/lib/time";

/**
 * Uyarlamalı öneri kartı (SPEC 5.9): "Uygula" günlük yeni kelime sayısını değiştirir, "Şimdilik kalsın" değiştirmez.
 * İkisinde de bu haftanın kararı verilmiş sayılır ve kart kaybolur. Karar sunucuda yeniden hesaplanır.
 */
export async function weeklySuggestionAction(formData: FormData): Promise<void> {
  const { supabase, userId, now } = await requireUser();
  const choice = formData.get("choice");
  const today = await loadToday(supabase, userId, now);
  const suggestion = await loadWeeklySuggestion(supabase, userId, today.date, {
    dailyNew: today.settings.daily_new,
    decidedWeek: today.weeklyDecisionWeek,
    firstStudyDate: today.firstStudyDate,
  });

  if (choice === "apply" && suggestion.show) {
    await saveSettings(supabase, userId, { ...today.settings, daily_new: suggestion.decision.next });
  }
  const { error } = await supabase
    .from("profiles")
    .update({ weekly_decision_week: weekStart(today.date) })
    .eq("user_id", userId);
  if (error) throw new Error(`Karar kaydedilemedi: ${error.message}`);
  revalidatePath("/");
}
