"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { type TopicsState, suggestTopics } from "@/lib/videos/topics-server";
import { LEARNED_LIMITS } from "@/lib/videos/video";
import { addUserVideo, type AddVideoResult, deleteVideo, openCatalogVideo, saveLearned, type SaveLearnedResult } from "@/lib/videos/videos-server";
import { URL_MAX } from "@/lib/videos/youtube";

// Video kütüphanesi (SPEC 8.2): bağlantı ekleme, katalogdan izleme, silme, "Ne öğrendin?", konu önerileri.

const idSchema = z.uuid();

const addSchema = z.object({
  url: z.string().max(URL_MAX),
  title: z.string().max(LEARNED_LIMITS.titleMax).nullable(),
});

export async function addVideoAction(
  input: z.input<typeof addSchema>,
): Promise<AddVideoResult | { ok: false; error: "failed" }> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase, userId, now } = await requireUser();
  try {
    return await addUserVideo(supabase, userId, now, { ...parsed.data, fallbackTitle: tr.videos.add.defaultTitle });
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Katalogdaki öğeyi izle: kayıt açılır ve izleme sayfasına gidilir (form action; JS olmadan da çalışır). */
export async function openCatalogAction(formData: FormData): Promise<void> {
  const key = formData.get("key");
  if (typeof key !== "string") redirect("/videos");
  const { supabase, userId, now } = await requireUser();
  const id = await openCatalogVideo(supabase, userId, now, key);
  redirect(id ? `/videos/${id}` : "/videos");
}

export async function deleteVideoAction(id: string): Promise<boolean> {
  if (!idSchema.safeParse(id).success) return false;
  const { supabase, userId } = await requireUser();
  try {
    await deleteVideo(supabase, userId, id);
    return true;
  } catch {
    return false;
  }
}

const learnedSchema = z.object({ id: idSchema, text: z.string().max(LEARNED_LIMITS.maxChars * 2) });

export async function saveLearnedAction(
  input: z.input<typeof learnedSchema>,
): Promise<SaveLearnedResult | { ok: false; error: "failed" }> {
  const parsed = learnedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "too_long" };
  const { supabase, userId, now } = await requireUser();
  try {
    return await saveLearned(supabase, userId, now, parsed.data);
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function suggestTopicsAction(): Promise<TopicsState> {
  const { supabase, userId, now } = await requireUser();
  try {
    return await suggestTopics(supabase, userId, now);
  } catch {
    return null;
  }
}

