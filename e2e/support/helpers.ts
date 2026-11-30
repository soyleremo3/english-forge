import { type BrowserContext, expect as baseExpect, type Locator, type Page } from "@playwright/test";
import { addDays } from "../../src/lib/time";
import { AI_MOCK_COOKIE, GUTENBERG_MOCK_COOKIE, OEMBED_MOCK_COOKIE } from "./preflight";

// Geliştirici araçlı e2e testlerinin ortak yardımcıları.
//
// Neden uzun bekleme: `next dev` sayfaları ilk açılışta derler ve Playwright'ın WebKit (iPhone) öykünmesi
// Windows'ta Chromium'dan belirgin yavaştır. Örnek (trace): "Tarihi 1 gün ileri al" action'ı sunucuda 3,1 sn
// sürdü; ardından WebKit'in Bugün sayfasını yükleyip çizmesi 5 sn'lik varsayılan beklemeyi aştı. Uygulama hatası
// değil: action çerezi yazıp "/" yönlendirmesini döndürüyordu. Bu yüzden dev testleri 30 sn bekler ve URL yerine
// sayfanın içeriğini (data-study-date) bekler.
export const expect = baseExpect.configure({ timeout: 30_000 });

export const e2eEmail = process.env.E2E_EMAIL ?? "";
export const e2ePassword = process.env.E2E_PASSWORD ?? "";

/**
 * Önce öğeyi ekranın ortasına getirip dokun. Windows'ta ekran ölçeği %100 değilse Playwright'ın WebKit iPhone
 * öykünmesi sabit alt menünün yerini yanlış hesaplar (gerçek cihazda olmaz); tıklama "menü üstte" diye
 * reddedilirse öğenin kendi click olayı tetiklenir. Gerçek telefondaki yerleşim docs/MANUAL_TESTS.md'de.
 */
export async function press(locator: Locator) {
  // Gönder düğmeleri hidrasyona kadar kapalı (src/hooks/use-hydrated.ts). WebKit + next dev'de hidrasyon 5 sn'yi
  // aşabilir; kapalı düğmeye yedek "click" olayı gönderilirse hiçbir şey olmaz. Önce etkinleşmesini bekle.
  await expect(locator).toBeEnabled({ timeout: 60_000 });
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  try {
    await locator.click({ timeout: 5_000 });
  } catch {
    await locator.dispatchEvent("click");
  }
}

export async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(e2eEmail);
  await page.getByLabel("Şifre").fill(e2ePassword);
  await press(page.getByRole("button", { name: "Giriş yap" }));
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible({ timeout: 60_000 });
}

/** Bugün ekranındaki çalışma günü (data-study-date). */
export async function studyDate(page: Page): Promise<string> {
  if (!/\/$/.test(page.url())) await page.goto("/");
  const attr = await page.locator("[data-study-date]").getAttribute("data-study-date", { timeout: 60_000 });
  if (!attr) throw new Error("Bugün ekranında data-study-date yok");
  return attr;
}

/** "Tarihi 1 gün ileri al": Bugün ekranının ertesi güne geldiği (yönlendirme + çizim) beklenir. */
export async function advanceOneDay(page: Page) {
  const expected = addDays(await studyDate(page), 1);
  await page.goto("/me");
  await press(page.getByRole("button", { name: "Tarihi 1 gün ileri al" }));
  await expect(page.locator(`[data-study-date="${expected}"]`)).toBeAttached({ timeout: 60_000 });
}

/** "N gün ileri al" formu; Bugün ekranının beklenen güne geldiğini doğrular. */
export async function advanceDays(page: Page, days: number, expected: string) {
  await page.goto("/me");
  await page.locator("#dev-advance-days").fill(String(days));
  await press(page.getByRole("button", { name: "İleri al" }));
  await expect(page.locator(`[data-study-date="${expected}"]`)).toBeAttached({ timeout: 60_000 });
}

export async function resetClock(page: Page) {
  await page.goto("/me");
  const back = page.getByRole("button", { name: "Gerçek tarihe dön" });
  if (await back.isVisible()) {
    await press(back);
    await expect(page.locator("[data-study-date]")).toBeAttached({ timeout: 60_000 });
  }
}

/** Sahte yapay zekâ modu çerezi ("ok" = sahte cevap, "fail" = Gemini hatası gibi). */
export async function aiMock(context: BrowserContext, page: Page, value: "ok" | "fail") {
  await context.addCookies([{ name: AI_MOCK_COOKIE, value, url: new URL(page.url()).origin }]);
}

/** Sahte Gutenberg modu çerezi: içe aktarma ağa çıkmaz, e2e/fixtures/test-book.epub kullanılır. */
export async function gutenbergMock(context: BrowserContext, page: Page) {
  await context.addCookies([{ name: GUTENBERG_MOCK_COOKIE, value: "1", url: new URL(page.url()).origin }]);
  const res = await page.request.get("/api/dev/preflight");
  const body: unknown = res.ok() ? await res.json() : null;
  if (!(typeof body === "object" && body !== null && (body as { gutenbergMock?: unknown }).gutenbergMock === true)) {
    throw new Error("Sahte Gutenberg modu etkin değil: test gerçek Gutenberg'e bağlanabilirdi, durduruldu.");
  }
}

/** Sahte oEmbed modu çerezi: video başlığı YouTube'a çıkmadan sahte gelir (SPEC 8.2). */
export async function oembedMock(context: BrowserContext, page: Page) {
  await context.addCookies([{ name: OEMBED_MOCK_COOKIE, value: "1", url: new URL(page.url()).origin }]);
  const res = await page.request.get("/api/dev/preflight");
  const body: unknown = res.ok() ? await res.json() : null;
  if (!(typeof body === "object" && body !== null && (body as { oembedMock?: unknown }).oembedMock === true)) {
    throw new Error("Sahte oEmbed modu etkin değil: test YouTube'a bağlanabilirdi, durduruldu.");
  }
}

/**
 * Kota güvenliği (testin içinde ikinci kilit): sahte mod çerezi sunucuda gerçekten etkin mi?
 * Değilse test hemen durur; hiçbir yapay zekâ isteği atılmaz.
 */
export async function assertMockActive(page: Page) {
  const res = await page.request.get("/api/dev/preflight");
  const body: unknown = res.ok() ? await res.json() : null;
  if (!(typeof body === "object" && body !== null && (body as { aiMock?: unknown }).aiMock === "ok")) {
    throw new Error("Sahte yapay zekâ modu etkin değil: test gerçek Gemini'yi çağırabilirdi, durduruldu.");
  }
}
