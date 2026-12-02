import { type BrowserContext, expect as baseExpect, type Frame, type Locator, type Page, test } from "@playwright/test";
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

/**
 * Dokununca anlam (SPEC 5.10): `scope` (CSS seçici) içindeki `word` kelimesine dokunur. Sentetik "click" GÖNDERMEZ.
 * - Chromium: kelimenin ekrandaki yerine gerçek fare tıklaması (pointerdown/up + click).
 * - WebKit (iPhone): Windows'ta ekran ölçeği koordinatları kaydırabildiği için kelimenin üstünde yalnızca
 *   pointerdown/pointerup (pointerType "touch") gönderilir; iOS'un düz metinde click üretmediği durumu taklit eder.
 * `frame` verilirse (EPUB bölüm iframe'i) kelime orada aranır. `move` piksel kaydırma (kaydırma = dokunma değil).
 */
export async function tapWord(page: Page, scope: string, word: string, opts: { frame?: Frame; move?: number } = {}) {
  const target = opts.frame ?? page.mainFrame();
  const synthetic = test.info().project.name.includes("iphone");
  const move = opts.move ?? 0;
  const point = await target.evaluate(
    ({ scope, word, synthetic, move }) => {
      const root = document.querySelector(scope) ?? document.body;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        // word "*": görünen ilk 2+ harfli kelime (Türkçe harfler dahil).
        const re = word === "*" ? /\p{L}{2,}/u : new RegExp(`\\b${word}\\b`);
        const i = n.textContent?.search(re) ?? -1;
        if (i < 0 || !n.parentElement || n.parentElement.getClientRects().length === 0) continue;
        n.parentElement.scrollIntoView({ block: "center" });
        const range = document.createRange();
        range.setStart(n, i + 1);
        range.setEnd(n, i + 2);
        const r = range.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (synthetic) {
          // Windows'ta ekran ölçeği %100 değilse WebKit öykünmesinin konumdan metin bulma API'leri kayar
          // (innerWidth 312, DPR 3,75 ölçüldü; press() ile aynı ortam sorunu). Bu tek dokunuş için yalnızca bu
          // noktada doğru aralığı döndür; pointer olayları ve uygulamanın kelime/cümle mantığı gerçek çalışır.
          const originalRange: unknown = Reflect.get(document, "caretRangeFromPoint");
          const originalPos: unknown = Reflect.get(document, "caretPositionFromPoint");
          const at = document.createRange();
          at.setStart(n, i + 1);
          Reflect.set(document, "caretPositionFromPoint", undefined);
          Reflect.set(document, "caretRangeFromPoint", (px: number, py: number) =>
            px === x && py === y
              ? at
              : typeof originalRange === "function"
                ? (originalRange as (a: number, b: number) => Range | null).call(document, px, py)
                : null,
          );
          setTimeout(() => {
            Reflect.set(document, "caretRangeFromPoint", originalRange);
            Reflect.set(document, "caretPositionFromPoint", originalPos);
          }, 0);
          const el = n.parentElement;
          const init = { bubbles: true, composed: true, pointerId: 7, isPrimary: true, pointerType: "touch", button: 0 };
          el.dispatchEvent(new PointerEvent("pointerdown", { ...init, clientX: x, clientY: y }));
          el.dispatchEvent(new PointerEvent("pointerup", { ...init, clientX: x, clientY: y + move }));
          return null;
        }
        const f = window.frameElement?.getBoundingClientRect();
        return { x: x + (f?.left ?? 0), y: y + (f?.top ?? 0) };
      }
      throw new Error(`Kelime bulunamadı: ${word}`);
    },
    { scope, word, synthetic, move },
  );
  if (!point) return;
  if (move === 0) {
    await page.mouse.click(point.x, point.y);
  } else {
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x, point.y + move, { steps: 5 });
    await page.mouse.up();
  }
}
