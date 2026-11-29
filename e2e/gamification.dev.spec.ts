import { expect as baseExpect, type Locator, type Page, test } from "@playwright/test";
import { addDays, isoWeekday } from "../src/lib/time";

// Seri, dondurma hakkı, rozet bildirimi, haftalık rapor ve uyarlamalı öneri (SPEC 5.9, 6).
// Yalnızca `npm run test:e2e:dev` ile çalışır: betik otomasyon hesabını hazırlar (kart yok, zorunlu görev
// yalnızca Tekrar → açılan her gün kendiliğinden tamamlanır) ve bitince veriyi temizler.
// Günler geliştirici aracının "N gün ileri al" formuyla atlanır: aradaki günler hiç açılmaz (kaçırılmış gün).

const expect = baseExpect.configure({ timeout: 30_000 });
const email = process.env.E2E_EMAIL ?? "";
const password = process.env.E2E_PASSWORD ?? "";

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır");

async function press(locator: Locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  try {
    await locator.click({ timeout: 5_000 });
  } catch {
    await locator.dispatchEvent("click");
  }
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await press(page.getByRole("button", { name: "Giriş yap" }));
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible({ timeout: 60_000 });
}

async function studyDate(page: Page): Promise<string> {
  const attr = await page.locator("[data-study-date]").getAttribute("data-study-date");
  if (!attr) throw new Error("Bugün ekranında data-study-date yok");
  return attr;
}

/** Tarihi `days` gün ileri alır; Bugün ekranının beklenen güne geldiğini doğrular. */
async function advance(page: Page, days: number, expected: string) {
  await page.goto("/me");
  await page.locator("#dev-advance-days").fill(String(days));
  await press(page.getByRole("button", { name: "İleri al" }));
  await expect(page.locator(`[data-study-date="${expected}"]`)).toBeAttached({ timeout: 60_000 });
}

async function resetClock(page: Page) {
  await page.goto("/me");
  const back = page.getByRole("button", { name: "Gerçek tarihe dön" });
  if (await back.isVisible()) await press(back);
}

const streakValue = (page: Page) => page.getByTestId("streak-value");

test("8 gün çalış, 1 gün kaçır (dondurma), seri bozulur, Pazar raporu ve Pazartesi önerisi", async ({ page }) => {
  test.setTimeout(900_000);
  await login(page);

  try {
    // Giriş günü de kendiliğinden tamamlanır. Senaryo bir sonraki Pazartesi başlar.
    const realDay = await studyDate(page);
    const toMonday = 8 - isoWeekday(realDay);
    // Giriş günü Pazar ise Pazartesi'ye bitişiktir ve seriye 1 gün ekler.
    const base = toMonday === 1 ? 1 : 0;
    const monday1 = addDays(realDay, toMonday);

    // --- 1. hafta Pazartesi → 2. hafta Pazartesi: 8 gün arka arkaya ---
    await advance(page, toMonday, monday1);
    await expect(streakValue(page)).toHaveText(new RegExp(`${1 + base} gün`));
    await expect(page.getByTestId("celebration")).toBeVisible();

    for (let day = 2; day <= 8; day++) {
      const date = addDays(monday1, day - 1);
      await advance(page, 1, date);
      const streak = day + base;
      await expect(streakValue(page)).toHaveText(new RegExp(`${streak} gün`));
      if (streak === 7) {
        // 7 günlük seri: rozet bildirimi ve 1 dondurma hakkı.
        await expect(page.getByTestId("badge-toast").filter({ hasText: "Yeni rozet: 7 günlük seri" })).toBeVisible({
          timeout: 20_000,
        });
        await expect(page.getByTestId("freezes")).toContainText("1/2");
      }
      if (day === 7) {
        // Pazar: haftalık rapor kartı.
        await expect(page.getByTestId("weekly-report")).toBeVisible();
        await expect(page.getByTestId("weekly-report")).toContainText("7/7");
      }
    }
    // 2. hafta Pazartesi: biten 1. hafta tam (7/7), sınav verisi yok → sayı değişmez, öneri kartı yok.
    await expect(page.getByTestId("weekly-suggestion")).toHaveCount(0);
    await expect(page.getByTestId("freezes")).toContainText("1/2");
    await expect(page.getByTestId("streak-broken")).toHaveCount(0);

    // --- Salı kaçırılır: hak otomatik kullanılır, seri bozulmaz ---
    const tuesday2 = addDays(monday1, 8);
    const wednesday2 = addDays(monday1, 9);
    await advance(page, 2, wednesday2);
    await expect(streakValue(page)).toHaveText(new RegExp(`${9 + base} gün`));
    await expect(page.getByTestId("freezes")).toContainText("0/2");
    await expect(page.getByTestId("streak-broken")).toHaveCount(0);

    await page.goto("/me");
    await expect(page.locator(`[data-date="${tuesday2}"]`)).toHaveAttribute("data-frozen", "true");
    await expect(page.locator(`[data-date="${wednesday2}"]`)).not.toHaveAttribute("data-frozen", "true");
    await expect(page.getByTestId("stat-freezes")).toContainText("0/2");
    await expect(page.getByTestId("stat-longest")).toContainText(`${9 + base} gün`);
    await expect(page.locator('[data-badge="streak_7"]')).toHaveAttribute("data-earned", "true");

    // --- Perşembe, Cuma, Cumartesi kaçırılır: hak yok, seri bozulur. Pazar dönüş günü ---
    const sunday2 = addDays(monday1, 13);
    await advance(page, 4, sunday2);
    await expect(page.getByTestId("streak-broken")).toBeVisible();
    await expect(page.getByTestId("streak-broken")).toContainText("Yeniden başlamak en önemli adım");
    await expect(streakValue(page)).toHaveText(/1 gün/);
    // Haftalık rapor: Pzt, Çar, Paz tamam → 3/7; önizleme azaltmayı gösterir.
    const report = page.getByTestId("weekly-report");
    await expect(report).toBeVisible();
    await expect(report).toContainText("3/7");
    await expect(report).toContainText("8 → 4");
    // Rapor kapatılabilir ve aynı gün yeniden çıkmaz.
    await press(page.getByRole("button", { name: "Raporu kapat" }));
    await expect(report).toHaveCount(0);
    await page.reload();
    await expect(page.locator(`[data-study-date="${sunday2}"]`)).toBeAttached();
    await expect(page.getByTestId("weekly-report")).toHaveCount(0);

    // --- 3. hafta Pazartesi: öneri kartı (4 gün çalışılmadı) → Uygula ---
    const monday3 = addDays(monday1, 14);
    await advance(page, 1, monday3);
    await expect(page.getByTestId("streak-broken")).toHaveCount(0);
    const suggestion = page.getByTestId("weekly-suggestion");
    await expect(suggestion).toBeVisible();
    await expect(suggestion).toContainText("8 → 4");
    await expect(suggestion).toContainText("4 gün çalışılmadı");
    await press(suggestion.getByRole("button", { name: "Uygula" }));
    await expect(page.getByTestId("weekly-suggestion")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(`[data-study-date="${monday3}"]`)).toBeAttached();
    await expect(page.getByTestId("weekly-suggestion")).toHaveCount(0);

    await page.goto("/me/settings");
    await expect(page.locator('input[name="daily_new"]')).toHaveValue("4");
  } finally {
    await resetClock(page);
  }
});
