import { type Page, test } from "@playwright/test";
import { advanceOneDay, aiMock, assertMockActive, expect, login, press, resetClock, tapWord } from "./support/helpers";

// Her yerde sözlük (SPEC 5.10). Gemini HİÇ çağrılmaz (`ef-ai-mock=ok`). Hazırlık (scripts/e2e-dev.ts, "dictionary"
// aşaması): bugünün grubu bitmiş, yapay zekâ açık. Dokunmalar sentetik click olmadan yapılır (helpers.tapWord).

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır");

const UNKNOWN = "zorbleflux";

async function closeSheet(page: Page) {
  await press(page.getByTestId("word-sheet").getByRole("button", { name: "Kapat" }));
  await expect(page.getByTestId("word-sheet")).toHaveCount(0);
}

/** Kart açılmadı: kısa bekleyip yokluğunu doğrular. */
async function expectNoSheet(page: Page) {
  await page.waitForTimeout(700);
  await expect(page.getByTestId("word-sheet")).toHaveCount(0);
}

/** Kart ekranın içinde; 360 px'te sayfa yatay taşmaz (genişlik ölçümü Chromium'da güvenilir). */
async function expectSheetFits(page: Page) {
  const box = await page.getByTestId("word-sheet").boundingBox();
  const vp = page.viewportSize();
  expect(box).not.toBeNull();
  if (!box || !vp) return;
  expect(box.y, "kart üstten taşıyor").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "kart yatay taşıyor").toBeLessThanOrEqual(vp.width + 1);
  if (test.info().project.name.includes("chromium")) {
    const { scrollWidth, width } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, "sayfa yatay taşıyor").toBeLessThanOrEqual(width);
  }
}

test("dokununca anlam: açık ve kapalı yerler, desteme ekle (manual), kaydırma, 360 px", async ({ page, context }) => {
  test.setTimeout(600_000);
  if (test.info().project.name.includes("chromium")) await page.setViewportSize({ width: 360, height: 780 });
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);
  const sheet = page.getByTestId("word-sheet");

  // --- Günlük test: soru cevaptan önce KAPALI, cevaptan sonra açık ---
  await page.goto("/study/daily-test");
  await expect(page.getByRole("heading", { name: "Günlük test" })).toBeVisible();
  await expect(page.locator("#quiz-answer")).toBeVisible();
  await expect(page.locator('[data-tappable="quiz"]')).toHaveCount(0);
  await tapWord(page, '[data-testid="quiz-prompt"]', "*");
  await expectNoSheet(page);
  await page.locator("#quiz-answer").fill("x");
  await page.locator("#quiz-answer").press("Enter");
  const quizOpen = page.locator('[data-tappable="quiz"]').first();
  await expect(quizOpen).toBeVisible();
  await tapWord(page, '[data-tappable="quiz"]', "*");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("word-meanings").or(sheet.getByText(/bulunamadı|değil/))).toBeVisible({ timeout: 60_000 });
  await expectSheetFits(page);
  await closeSheet(page);

  // --- Cümleler: hedef kelime ve örnek cümle açık; kendi cümlemdeki listede olmayan kelime → Desteme ekle (manual) ---
  await page.goto("/sentences");
  await expect(page.locator('[data-tappable="sentences"]').first()).toBeVisible();
  await tapWord(page, 'form label [data-tappable="sentences"]', "*");
  await expect(sheet).toContainText("Kelime bankandan", { timeout: 60_000 });
  await closeSheet(page);
  // Yazı kutusuna dokunmak sözlüğü açmaz.
  const box = page.locator("form").filter({ has: page.locator("textarea") }).first();
  await box.locator("textarea").click();
  await expectNoSheet(page);
  await box.locator("textarea").fill(`The ${UNKNOWN} keeps the garden quiet.`);
  await press(box.getByRole("button", { name: "Kaydet" }));
  await expect(page.getByText(`The ${UNKNOWN} keeps`)).toBeVisible();
  // Kaydırma (40 px) dokunma sayılmaz.
  await tapWord(page, "#sentence-list-title + ol", UNKNOWN, { move: 40 });
  await expectNoSheet(page);
  await tapWord(page, "#sentence-list-title + ol", UNKNOWN);

  await expect(sheet).toContainText("Yapay zekâdan", { timeout: 60_000 });
  await expect(sheet).toContainText(`sahte anlam (${UNKNOWN})`);
  await expectSheetFits(page);
  await press(sheet.getByRole("button", { name: "Desteme ekle" }));
  await expect(sheet).toContainText("Destene eklendi.");
  await closeSheet(page);
  await page.goto("/words?source=manual");
  await expect(page.getByText(UNKNOWN).first()).toBeVisible();

  // --- Kelime bankası detayı: örnek cümle açık ---
  await press(page.getByText(UNKNOWN).first());
  await expect(page.getByRole("heading", { level: 1, name: UNKNOWN })).toBeVisible();
  await expect(page.getByText("keeps the garden quiet").first()).toBeVisible();
  await tapWord(page, "main", "garden");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("word-meanings")).toBeVisible({ timeout: 60_000 });
  await closeSheet(page);

  // --- IELTS Reading: metin gönderimden önce AÇIK, sorular KAPALI ---
  await page.goto("/ielts/reading");
  const start = page.getByRole("button", { name: "Başla" });
  await expect(start).toBeEnabled({ timeout: 180_000 });
  await press(start);
  await expect(page.getByText("Mock: Bees on the Rooftops")).toBeVisible({ timeout: 60_000 });
  await tapWord(page, '[data-testid="q-1"]', "*");
  await expectNoSheet(page);
  await tapWord(page, '[data-testid="passage"]', "balconies");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("word-meanings")).toBeVisible({ timeout: 60_000 });
  await expectSheetFits(page);
  await closeSheet(page);

  // --- Kelime kartı (ertesi gün tekrarı): örnek cümle çevrilmeden KAPALI, çevrilince açık ---
  await page.goto("/me");
  await advanceOneDay(page);
  await page.goto("/study/review");
  const example = page.getByTestId("card-example").first();
  await expect(example).toBeAttached({ timeout: 60_000 });
  // Çevrilmeden önce örnek cümle dokunulabilir değil (ön yüze dokunmak kartı çevirir, bu yüzden DOM'dan bakılır).
  await expect(page.locator('[data-tappable="card"]')).toHaveCount(0);
  await page.keyboard.press(" ");
  await expect(page.locator('[data-tappable="card"]').first()).toBeAttached();
  await page.waitForTimeout(700); // çevirme animasyonu
  await tapWord(page, '[data-tappable="card"]', "*");
  await expect(sheet).toBeVisible();
  await expectSheetFits(page);
  // Dokunuş kartı geri çevirmez.
  await expect(page.locator('[data-tappable="card"]').first()).toBeAttached();
  await closeSheet(page);
  await resetClock(page);
});
