import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseGermanSettingsForm, resolveSettings } from "./settings";

// Almanca ayarları (docs/DE_SPEC.md 4)
describe("Almanca ayarları", () => {
  it("varsayılanlar DE_SPEC 4'teki değerler", () => {
    expect({
      de_daily_new: DEFAULT_SETTINGS.de_daily_new,
      de_review_cap: DEFAULT_SETTINGS.de_review_cap,
      de_extra_new: DEFAULT_SETTINGS.de_extra_new,
      de_require_article: DEFAULT_SETTINGS.de_require_article,
      de_required: DEFAULT_SETTINGS.de_required,
      de_daily_minutes: DEFAULT_SETTINGS.de_daily_minutes,
    }).toEqual({
      de_daily_new: 5,
      de_review_cap: 40,
      de_extra_new: 5,
      de_require_article: true,
      de_required: true,
      de_daily_minutes: 15,
    });
  });

  it("eski profilde Almanca alanları yoksa varsayılan gelir, required_tasks değişmez", () => {
    const s = resolveSettings({ required_tasks: ["review"], daily_new: 10 });
    expect(s.required_tasks).toEqual(["review"]);
    expect(s.de_required).toBe(true);
    expect(s.de_daily_new).toBe(5);
  });

  function form(values: Record<string, string | null>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) if (v !== null) fd.append(k, v);
    return fd;
  }
  const valid = {
    de_section: "1",
    de_daily_new: "7",
    de_review_cap: "60",
    de_extra_new: "0",
    de_daily_minutes: "30",
    de_require_article: null,
    de_required: "on",
  };

  it("form bölümü yoksa null döner (ayar değişmez)", () => {
    expect(parseGermanSettingsForm(form({ de_daily_new: "7" }))).toBeNull();
  });

  it("geçerli formu tiplere çevirir; işaretsiz kutu false", () => {
    expect(parseGermanSettingsForm(form(valid))).toEqual({
      ok: true,
      settings: {
        de_daily_new: 7,
        de_review_cap: 60,
        de_extra_new: 0,
        de_daily_minutes: 30,
        de_require_article: false,
        de_required: true,
      },
    });
  });

  it("sınır dışı değerleri reddeder: yeni 0–20, tekrar 10–200, ek 0–20, dakika 15–120", () => {
    const res = parseGermanSettingsForm(
      form({ ...valid, de_daily_new: "21", de_review_cap: "5", de_extra_new: "25", de_daily_minutes: "10" }),
    );
    expect(res?.ok).toBe(false);
    if (res && !res.ok) {
      expect(Object.keys(res.errors).sort()).toEqual(["de_daily_minutes", "de_daily_new", "de_extra_new", "de_review_cap"]);
    }
  });
});
