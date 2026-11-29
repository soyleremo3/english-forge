"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { getDayOffset } from "@/lib/dev/clock";
import { DEV_DAY_OFFSET_COOKIE, isDevToolsEnabled, parseDayOffset } from "@/lib/dev/dev-tools";
import { deleteStudyDay } from "@/lib/study-days";
import { getStudyDate } from "@/lib/time";

// Geliştirici araçları (yalnızca `next dev`). Production'da her action 404 döner ve hiçbir şey yapmaz.

function assertDev(): void {
  if (!isDevToolsEnabled()) notFound();
}

/** (Simüle edilen) bugünün study_days kaydını siler: görevler, günün XP'si ve seriye katkısı. */
export async function devResetToday(): Promise<void> {
  assertDev();
  const { supabase, userId, now } = await requireUser();
  await deleteStudyDay(supabase, userId, getStudyDate(now));
  redirect("/");
}

async function advance(days: number): Promise<void> {
  const next = parseDayOffset(String((await getDayOffset()) + days));
  (await cookies()).set(DEV_DAY_OFFSET_COOKIE, String(next), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** Tarihi bir gün ileri alır (ertesi günü denemek için). */
export async function devAdvanceDay(): Promise<void> {
  assertDev();
  await requireUser();
  await advance(1);
  redirect("/");
}

/**
 * Tarihi N gün ileri alır. Aradaki günler hiç açılmadan atlanır: seri ve dondurma hakkı için
 * "kaçırılan gün" senaryosu (ör. 2 gün ileri = 1 gün kaçırıldı).
 */
export async function devAdvanceDays(formData: FormData): Promise<void> {
  assertDev();
  await requireUser();
  const days = Number(formData.get("days"));
  if (Number.isInteger(days) && days >= 1 && days <= 60) await advance(days);
  redirect("/");
}

/** Gerçek tarihe döner. */
export async function devResetClock(): Promise<void> {
  assertDev();
  await requireUser();
  (await cookies()).delete(DEV_DAY_OFFSET_COOKIE);
  redirect("/");
}
