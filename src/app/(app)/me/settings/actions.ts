"use server";

import { requireUser } from "@/lib/auth/current-user";
import {
  type GermanSettingsKey,
  parseGermanSettingsForm,
  parseSettingsForm,
  type Settings,
  type SettingsFieldErrors,
} from "@/lib/settings";
import { loadSettings, saveSettings } from "@/lib/study-days";

export type SettingsFormState =
  | { status: "idle" }
  | { status: "saved"; settings: Settings }
  | { status: "invalid"; errors: SettingsFieldErrors & Partial<Record<GermanSettingsKey, string[]>> }
  | { status: "error" };

export async function saveSettingsAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const parsed = parseSettingsForm(formData);
  const german = parseGermanSettingsForm(formData);
  if (!parsed.ok || (german && !german.ok)) {
    return {
      status: "invalid",
      errors: { ...(parsed.ok ? {} : parsed.errors), ...(german && !german.ok ? german.errors : {}) },
    };
  }

  const { supabase, userId } = await requireUser();
  try {
    // Formda olmayan ayarlar (okuyucu yazı boyutu ve teması) korunur.
    const settings: Settings = {
      ...(await loadSettings(supabase, userId)),
      ...parsed.settings,
      ...(german?.ok ? german.settings : {}),
    };
    await saveSettings(supabase, userId, settings);
    return { status: "saved", settings };
  } catch {
    return { status: "error" };
  }
}
