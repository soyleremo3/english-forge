import { type Locator, type Page, test } from "@playwright/test";
import { aiMock, assertMockActive, expect, login, press } from "./support/helpers";

// IELTS Reading ve Listening alıştırmaları (SPEC 9.4). Gemini HİÇ çağrılmaz: sahte mod bankadaki ilk seti
// "Mock: ..." başlığıyla döndürür (Reading: "Bees on the Rooftops", Listening: "Joining a Sports Centre").
// Cevapları sunucu kodla kontrol eder; Listening metni cevaplar gönderilene kadar sayfada yoktur.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

/** Next önceki sayfaları gizli (Activity) tutabilir: aynı test kimliği iki kez bulunabilir; görünen seçilir. */
const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });

/**
 * Formu gönder. WebKit öykünmesinde (Windows ölçekleme) sabit alt menü alttaki düğmeye tıklamayı engelliyor ve
 * yedek dispatchEvent("click") formu göndermiyor (e2e/support/helpers.ts press). WebKit'te requestSubmit kullanılır;
 * düğmenin kendisi Chromium'da gerçek tıklamayla denenir.
 */
async function submitForm(page: Page) {
  const button = vis(page, "practice-submit");
  await expect(button).toBeEnabled(HYDRATION);
  if (test.info().project.name.includes("chromium")) await press(button);
  else await vis(page, "practice-form").evaluate((f) => (f as HTMLFormElement).requestSubmit());
}

const HYDRATION = { timeout: 180_000 };
async function pressAfterLoad(locator: Locator) {
  await expect(locator).toBeEnabled(HYDRATION);
  await press(locator);
}

async function expectNoOverflow(page: Page, name: string) {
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

async function expectLabelAndLink(page: Page) {
  await expect(vis(page, "practice-label").first()).toHaveText("Alıştırmadır, gerçek sınav değildir");
  const link = vis(page, "bc-link").first();
  await expect(link).toHaveAttribute("href", "https://takeielts.britishcouncil.org/prepare/ielts-ready");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
}

test("Reading: metin + 10 soru, kodla kontrol (9/10), sonuçta doğrusu; Listening: metin gizli, 8 soru, sonra metin görünür", async ({
  page,
  context,
}) => {
  test.setTimeout(1_200_000);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  // --- Reading ---
  await page.goto("/ielts/reading");
  await expect(page.locator("[data-app-nav]").getByRole("link", { name: "Çalış" })).toHaveAttribute("aria-current", "page");
  await expectLabelAndLink(page);
  await pressAfterLoad(page.getByRole("button", { name: "Başla" }));
  await expect(page.getByText("Mock: Bees on the Rooftops")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Yapay zekâ metni")).toBeVisible();
  await expect(vis(page, "passage")).toContainText("balconies");
  await expectNoOverflow(page, "reading");

  const tfng = ["TRUE", "FALSE", "NOT GIVEN", "FALSE"]; // 4. soru bilerek yanlış (doğrusu TRUE)
  for (const [i, v] of tfng.entries()) await vis(page, `q-${i + 1}`).getByLabel(v, { exact: true }).check();
  await vis(page, "q-5").locator("select").selectOption("1");
  await vis(page, "q-6").locator("select").selectOption("0");
  await vis(page, "q-7").locator("select").selectOption("4");
  await vis(page, "q-8").locator("input").fill("Balconies.");
  await vis(page, "q-9").locator("input").fill("wildflower meadows");
  await vis(page, "q-10").locator("input").fill("food");
  await submitForm(page);
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await expect(vis(page, "practice-score")).toHaveText("9 / 10 doğru");
  await expect(vis(page, "result-4")).toHaveAttribute("data-correct", "0");
  await expect(vis(page, "result-4")).toContainText("Doğrusu: TRUE");
  await expect(vis(page, "result-8")).toHaveAttribute("data-correct", "1");
  await expectLabelAndLink(page);
  await expectNoOverflow(page, "reading-result");

  // --- Listening ---
  await page.goto("/ielts/listening");
  await expectLabelAndLink(page);
  await pressAfterLoad(page.getByRole("button", { name: "Başla" }));
  await expect(page.getByText("Mock: Joining a Sports Centre")).toBeVisible({ timeout: 60_000 });
  // Metin dinlerken gizli: konuşmanın cümleleri sayfada yok.
  await expect(page.getByText("Riverside Sports Centre").filter({ visible: true })).toHaveCount(0);
  const player = vis(page, "listening-player");
  await expect(player).toBeVisible();
  await expect(player.getByRole("button", { name: "Dinle", exact: true }).or(player.getByText("sesli okuyamıyor"))).toBeVisible();
  await expectNoOverflow(page, "listening");

  for (const [i, v] of ["1", "2", "0", "1"].entries()) await vis(page, `q-${i + 1}`).locator(`input[value="${v}"]`).check();
  await vis(page, "q-5").locator("input").fill("22");
  await vis(page, "q-6").locator("input").fill("soles");
  await vis(page, "q-7").locator("input").fill("photo");
  await vis(page, "q-8").locator("input").fill("tree"); // yazım hatası: yanlış
  await submitForm(page);
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await expect(vis(page, "practice-score")).toHaveText("7 / 8 doğru");
  await expect(vis(page, "result-8")).toContainText("Doğrusu: three");
  await expect(vis(page, "script")).toContainText("Riverside Sports Centre");

  // --- Geçmiş: puanlar görünür ---
  await page.goto("/ielts");
  const history = vis(page, "ielts-history");
  await expect(history).toContainText("Listening alıştırması");
  await expect(history).toContainText("7/8");
  await expect(history).toContainText("9/10");
});
