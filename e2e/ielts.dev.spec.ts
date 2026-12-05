import { type Locator, type Page, test } from "@playwright/test";
import { addDays } from "../src/lib/time";
import { aiMock, assertMockActive, expect, login, press, studyDate } from "./support/helpers";

// IELTS ana ekranı ve Writing Task 1/2 (SPEC 9.1). Gemini HİÇ çağrılmaz: `ef-ai-mock` çerezi sahte cevabı açar.
// Sahte kurallar: Task 1 verisi çizgi grafik ("Mock data: ..."), Task 2 konusu "Mock topic: ...", geri bildirimde
// kriterler 7 / 7 / 6,5 / 6,5 → görev bandı 6,75 değil 6,5 (aşağı yuvarlama), ilk paragrafta "a apple" → "an apple".
// Hazırlık (scripts/e2e-dev.ts, "ielts" aşaması): yapay zekâ açık, sınav tarihi boş, deneme yok.
// Not: Next önceki sayfaları gizli (Activity) tutabildiği için aynı test kimliği iki kez bulunabilir; görünen seçilir.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const SENTENCE = "In 2010 i saw a apple and the museum had 120 thousand visitors. "; // 13 kelime
const paragraphs = (n: number) =>
  Array.from({ length: Math.ceil(n / 4) }, (_, i) => SENTENCE.repeat(Math.min(4, n - i * 4)).trim()).join("\n\n");
const TASK1_TEXT = paragraphs(12); // 156 kelime, 3 paragraf
const TASK2_TEXT = paragraphs(20); // 260 kelime, 5 paragraf
const DRAFT1 = "ef-ielts-draft-v1:writing_task1";
const DRAFT2 = "ef-ielts-draft-v1:writing_task2";

async function expectNoOverflow(page: Page, name: string) {
  // WebKit öykünmesi Windows'ta genişliği yanlış ölçer (e2e/mobile-360); genişlik Chromium'da denetlenir.
  if (!test.info().project.name.includes("chromium")) return;
  const size = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(300);
  const { scrollWidth, width } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${name}: 360 px'te yatay taşma`).toBeLessThanOrEqual(width);
  if (size) await page.setViewportSize(size);
}

/**
 * Tam sayfa yüklemesinden sonraki ilk etkileşim: WebKit (iPhone öykünmesi) + `next dev` Windows'ta hidrasyonu
 * 1 dakikayı aşabiliyor (ölçüm: /journal dahil her sayfa 55–85 sn). Düğme etkinleşene kadar uzun beklenir.
 */
const HYDRATION = { timeout: 180_000 };
async function pressAfterLoad(locator: Locator) {
  await expect(locator).toBeEnabled(HYDRATION);
  await press(locator);
}

/** /ielts/* sayfalarında alt menüde Çalış seçili (SPEC 9.1); masaüstü ve iPhone (WebKit). */
async function expectStudyTab(page: Page) {
  const nav = page.locator("[data-app-nav]");
  await expect(nav.locator('a[aria-current="page"]')).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Çalış" })).toHaveAttribute("aria-current", "page");
}

const draft = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k) ?? "", key);

test("IELTS: hedef, Task 1 grafik + taslak + geri bildirim, Task 2 konu + süre aşımı, kota yokken kayıt", async ({
  page,
  context,
}) => {
  test.setTimeout(1_200_000);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  try {
    // --- Ana ekran: tarih yok → "Tarih belirle"; tarih + hedef band kaydedilir ---
    await page.goto("/ielts");
    await expect(page.getByText("Sınav tarihi belirlenmedi.")).toBeVisible();
    await expect(page.getByText("Henüz deneme yok.", { exact: false })).toBeVisible();
    await expectNoOverflow(page, "ielts-bos");
    await page.goto("/me");
    await expect(page.getByTestId("stat-ielts")).toContainText("Tarih belirle");
    await press(page.getByTestId("stat-ielts").getByRole("link"));
    await expect(page).toHaveURL(/\/ielts$/);
    await expectStudyTab(page);

    const today = await studyDate(page); // Bugün ekranına gider
    await page.goto("/ielts");
    await pressAfterLoad(page.getByRole("button", { name: "Tarih belirle" }));
    await page.getByLabel("Sınav tarihi").fill(addDays(today, 100));
    await page.getByLabel("Hedef band").selectOption("6.5");
    await press(page.getByRole("button", { name: "Kaydet" }));
    await expect(page.getByTestId("ielts-countdown")).toHaveText("Sınava 100 gün");
    await expect(page.getByTestId("ielts-target")).toHaveText("Hedef band: 6,5");
    await page.goto("/me");
    await expect(page.getByTestId("stat-ielts")).toContainText("100 gün");

    // --- Task 1: veri yapay zekâdan (sahte), grafik SVG; sayaç; taslak yenilemede kalır ---
    await page.goto("/study");
    await press(page.getByRole("link", { name: /Writing Task 1/ }));
    await expect(page).toHaveURL(/\/ielts\/write\/task1$/);
    await expectStudyTab(page);
    await pressAfterLoad(page.getByRole("button", { name: "Başla" }));
    const chart = page.getByTestId("task1-chart");
    await expect(chart.locator("svg")).toBeVisible();
    await expect(chart).toContainText("Mock data");
    await expect(chart.locator("svg polyline")).toHaveCount(2);
    await expect(page.getByTestId("ielts-timer")).toContainText("Kalan süre");
    await expect(page.getByTestId("ielts-timer")).toContainText(/1\d:\d\d|20:00/);

    const answer = page.getByLabel("Yanıtın");
    await answer.fill(TASK1_TEXT);
    await expect(page.getByTestId("ielts-word-count")).toContainText("156 kelime");
    await expect.poll(() => draft(page, DRAFT1)).toContain("apple");
    await expectNoOverflow(page, "ielts-task1");
    await page.reload();
    await expect(answer).toHaveValue(TASK1_TEXT, HYDRATION);
    await expect(page.getByTestId("task1-chart")).toContainText("Mock data");
    await expect(page.getByTestId("ielts-word-count")).toContainText("156 kelime");

    // --- Kaydet: +30 XP (Günlük yazı görevi), tek istekli geri bildirim, band 6,5 (aşağı yuvarlama) ---
    await press(page.getByRole("button", { name: "Kaydet ve geri bildirim al" }));
    await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 60_000 });
    await expectStudyTab(page);
    await expect(page.getByText("Kaydedildi. +30 XP", { exact: false })).toBeVisible();
    const feedback = page.getByTestId("ielts-feedback");
    await expect(feedback).toBeVisible();
    await expect(page.getByTestId("ielts-band")).toContainText("6,5");
    await expect(page.getByTestId("ielts-band")).toContainText("Tahmini, resmi değildir");
    await expect(page.getByTestId("criterion-task")).toContainText("Task Achievement");
    await expect(page.getByTestId("criterion-lexical")).toContainText("6,5");
    const para = page.getByTestId("ielts-paragraph");
    await expect(para.locator("ins").first()).toBeVisible();
    await expect(para.locator("del").first()).toBeVisible();
    await expect(para).toContainText("yalnızca bu paragraf");
    // Next, önceki sayfayı gizli tutabilir (Activity): yalnızca görünen grafik.
    await expect(page.getByTestId("task1-chart").filter({ visible: true })).toBeVisible();
    expect(await draft(page, DRAFT1)).toBe("");
    await expectNoOverflow(page, "ielts-deneme");

    await page.goto("/");
    await expect(page.getByRole("link", { name: /Günlük yazı/ })).toContainText("Tamamlandı");
    await page.goto("/errors");
    await expect(page.getByText("IELTS yazma").first()).toBeVisible();

    // --- Task 2: yapay zekâ konusu; bırak → hazır konu ---
    await page.goto("/ielts/write/task2");
    await pressAfterLoad(page.getByRole("button", { name: "Yapay zekâ konu üretsin" }));
    await expect(page.getByTestId("ielts-prompt")).toContainText("Mock topic");
    await expect(page.getByTestId("ielts-prompt")).toContainText("Yapay zekâ konusu");
    await press(page.getByRole("button", { name: "Bu konuyu bırak" }));
    await press(page.getByRole("button", { name: /Taslak silinsin mi/ }));
    await press(page.getByRole("button", { name: "Başla (hazır konu)" }));
    await expect(page.getByTestId("ielts-prompt")).toContainText("Hazır konu");
    await page.getByLabel("Yanıtın").fill(TASK2_TEXT);
    await expect(page.getByTestId("ielts-word-count")).toContainText("260 kelime");
    await expect.poll(() => draft(page, DRAFT2)).toContain("apple");

    // Süre aşımı: başka sayfadayken taslaktaki süreyi 41 dakikaya çek (sayfa açıkken süre her saniye yazılır).
    await page.goto("/ielts");
    await page.evaluate((k) => {
      const d = JSON.parse(localStorage.getItem(k) ?? "{}");
      d.elapsedSeconds = 41 * 60;
      localStorage.setItem(k, JSON.stringify(d));
    }, DRAFT2);
    await page.goto("/ielts/write/task2");
    await expect(page.getByTestId("ielts-timer")).toContainText(/Süre aşıldı \+\d+ dk/, HYDRATION);
    await expect(page.getByLabel("Yanıtın")).toBeEditable();
    await expect(page.getByLabel("Yanıtın")).toHaveValue(TASK2_TEXT);

    // --- Kota yok (sahte hata): yanıt yine kaydedilir, geri bildirim sonra istenir ---
    await aiMock(context, page, "fail");
    await pressAfterLoad(page.getByRole("button", { name: "Kaydet ve geri bildirim al" }));
    await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 60_000 });
    await expectStudyTab(page);
    await expect(page.getByText("Kaydedildi.", { exact: true })).toBeVisible(); // Günlük yazı zaten tamam: XP yok
    // Yavaş tarayıcıda bekleme sırasında süre ilerlemeye devam eder: +1 dk ya da daha fazlası.
    await expect(page.getByText(/Süre aşıldı \+\d+ dk/)).toBeVisible();
    await expect(page.getByText("Yapay zekâ şu an çalışmadı. Biraz sonra tekrar dene. Yanıtın kaydedildi", { exact: false })).toBeVisible();
    await aiMock(context, page, "ok");
    await pressAfterLoad(page.getByRole("button", { name: "Geri bildirim iste" }));
    await expect(page.getByTestId("ielts-feedback")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("criterion-task")).toContainText("Task Response");

    // --- Geçmiş ve grafik ---
    await page.goto("/ielts");
    const history = page.getByTestId("ielts-history");
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history).toContainText(/süre aşıldı \+\d+ dk/);
    await expect(history).toContainText("Tahmini, resmi değildir");
    await expect(page.getByTestId("band-chart").locator("svg")).toBeVisible();
    await expect(page.getByTestId("band-target")).toBeVisible();
    await expectNoOverflow(page, "ielts-gecmis");
  } finally {
    await context.clearCookies({ name: "ef-ai-mock" });
  }
});
