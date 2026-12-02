import { type Frame, type Page, test } from "@playwright/test";
import { aiMock, assertMockActive, expect, gutenbergMock, login, press, tapWord } from "./support/helpers";

// Kitaplık ve okuyucu (SPEC 8.1). Gemini ve Gutenberg HİÇ çağrılmaz: `ef-ai-mock=ok` sahte sözlük/özet cevabı,
// `ef-gutenberg-mock=1` içe aktarmada e2e/fixtures/test-book.epub'ı kullanır. Deneme kitabı "The Lantern":
// "lantern" listede yok (yapay zekâ yolu), "house" ve "carry" NGSL'de (kelime bankası yolu).
// Hazırlık (scripts/e2e-dev.ts, "reading" aşaması): yapay zekâ açık, kitaplık ve Storage boş.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const EPUB = "e2e/fixtures/test-book.epub";
const PDF = "e2e/fixtures/test-book.pdf";

/** foliate-js kapalı shadow DOM kullanır; bölüm iframe'i sayfanın çerçeveleri arasından bulunur. */
async function chapterFrame(page: Page, text: string): Promise<Frame> {
  let found: Frame | null = null;
  await expect
    .poll(
      async () => {
        for (const f of page.frames()) {
          const has = await f.evaluate((t) => document.body?.textContent?.includes(t) ?? false, text).catch(() => false);
          if (has) {
            found = f;
            return true;
          }
        }
        return false;
      },
      { timeout: 60_000 },
    )
    .toBe(true);
  return found as unknown as Frame;
}

test("kitaplık, okuyucu, sözlük, desteme ekle, özet, okuma süresi, PDF, Gutenberg, silme", async ({ page, context }) => {
  test.setTimeout(480_000);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);
  await gutenbergMock(context, page);

  // --- Yükleme: kayıt → Storage → doğrulama; kapsama hesaplanır ---
  await page.goto("/library");
  await expect(page.getByText("Henüz kitap yok.", { exact: false })).toBeVisible();
  await page.getByLabel("EPUB ya da PDF dosyası").setInputFiles(EPUB);
  await press(page.getByRole("button", { name: "Yükle" }));
  await expect(page.getByText("Kitap eklendi.")).toBeVisible({ timeout: 90_000 });
  const lantern = page.getByTestId("book-item").filter({ hasText: "The Lantern" });
  await expect(lantern).toBeVisible();
  await expect(lantern.getByTestId("book-coverage")).toContainText("Tahmini kapsama", { timeout: 30_000 });
  await expect(page.getByTestId("storage-usage")).toContainText("Sunucuda");

  // Veri trafiği (SPEC 8.1): yüklenen dosya bu cihazda saklandı; okuyucu Storage'dan yeniden indirmez.
  const downloads: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "GET" && /\/storage\/v1\/object\/(authenticated\/)?books\//.test(req.url())) downloads.push(req.url());
  });

  // --- Okuyucu: kelimeye dokun → yapay zekâ (sahte), ikinci dokunuş önbellekten ---
  await press(lantern.getByRole("link", { name: "Oku" }));
  await expect(page.getByTestId("epub-view")).toBeVisible({ timeout: 60_000 });
  const ch1 = await chapterFrame(page, "old lantern");
  // Dokunuş gerçek: Chromium'da fare, iPhone'da click'siz pointer olayları (kaydırma kontrolü e2e/dictionary'de;
  // foliate sürükleyerek seçimde sayfayı çevirdiği için burada yapılmaz).
  const sheet = page.getByTestId("word-sheet");
  await tapWord(page, "body", "lantern", { frame: ch1 });
  await expect(sheet).toContainText("Yapay zekâdan", { timeout: 60_000 });
  await expect(sheet.getByTestId("word-meanings")).toContainText("sahte anlam (lantern)");
  await expect(sheet).toContainText("Sahte çeviri.");
  await expectSheetFits(page);
  await press(sheet.getByRole("button", { name: "Kapat" }));
  await tapWord(page, "body", "lantern", { frame: ch1 });
  await expect(sheet).toContainText("Önbellekten", { timeout: 60_000 });

  // --- Desteme ekle: listede olmayan kelime source='book' olarak eklenir ---
  await press(sheet.getByRole("button", { name: "Desteme ekle" }));
  await expect(sheet).toContainText("Destene eklendi.");
  await press(sheet.getByRole("button", { name: "Kapat" }));

  // --- Kelime bankası: "carried" → carry (kök), listede ve çalışılmamış → öne alınır ---
  await tapWord(page, "body", "carried", { frame: ch1 });
  await expect(sheet).toContainText("Kelime bankandan", { timeout: 60_000 });
  await expect(sheet).toContainText("(carry)");
  await press(sheet.getByRole("button", { name: "Desteme ekle" }));
  await expect(sheet).toContainText("Öne alındı.");
  await press(sheet.getByRole("button", { name: "Kapat" }));

  // --- Yazı boyutu ve tema bütün kitaplar için ortak, yenilemede korunur ---
  await press(page.getByRole("button", { name: "Yazıyı büyüt" }));
  await press(page.getByRole("button", { name: "Koyu tema" }));
  await page.waitForTimeout(1500); // ayar kaydı 0,8 sn gecikmeli
  // --- Bölüm sonu: sonraki bölüme geçince özet önerilir ---
  // Dar ekranda bölüm birden çok sayfa sürebilir: bölüm bitene kadar sayfa çevrilir.
  const chapterEnd = page.getByText("Bölüm bitti.");
  for (let i = 0; i < 6 && !(await chapterEnd.isVisible()); i++) {
    await press(page.getByRole("button", { name: "Sonraki sayfa" }).last());
    await chapterEnd.waitFor({ state: "visible", timeout: 3_000 }).catch(() => undefined);
  }
  await expect(chapterEnd).toBeVisible({ timeout: 30_000 });
  await press(page.getByRole("button", { name: "Özetle" }).last());
  await page.getByLabel("Özetin").fill("mina had a old lantern and i liked it");
  // WebKit öykünmesi Windows'ta ekran ölçeği %100 değilse tıklamayı alt menüye düşürebilir (e2e/mobile-360);
  // gönder düğmesinin kendi click olayı tetiklenir.
  const check = page.getByRole("button", { name: "Kontrol et" });
  await expect(check).toBeEnabled({ timeout: 60_000 });
  await check.dispatchEvent("click");
  const feedback = page.getByTestId("summary-feedback");
  await expect(feedback).toBeVisible({ timeout: 60_000 });
  await expect(feedback).toContainText("Bölümü anlamışsın.");
  await expect(feedback.locator("ins").first()).toBeVisible();

  // --- Okuma süresi: 60 sn etkileşimli okuma = 1 dakika (görev sayacı ve XP) ---
  await expect(page.getByTestId("reading-minutes")).toHaveText("Bugün 1/15 dk", { timeout: 120_000 });

  // Konum, boyut ve tema yenilemede korunur.
  await page.reload();
  await expect(page.getByTestId("epub-view")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Açık tema" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Yazı boyutu %110")).toBeAttached();
  await chapterFrame(page, "tiny boat");
  expect(downloads, "kitap dosyası yeniden indirildi").toEqual([]);

  // 360 px genişlikte okuyucu yatay taşmaz (WebKit öykünmesi Windows'ta genişliği yanlış ölçtüğü için Chromium'da).
  if (test.info().project.name.includes("chromium")) {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(500);
    const { scrollWidth, width } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, "okuyucu 360 px'te yatay taşıyor").toBeLessThanOrEqual(width);
  }

  // --- Hata defteri: özetteki hatalar source='reading' ---
  await page.goto("/errors");
  await expect(page.getByText("an old", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("okuma özeti").first()).toBeVisible();

  // --- Bugün: Okuma görevi (isteğe bağlı) sayacı ---
  await page.goto("/");
  const readingTask = page.getByRole("link", { name: /Okuma \(15 dk\)/ });
  await expect(readingTask).toContainText("1/15 dk");
  await expect(readingTask).toContainText("isteğe bağlı");

  // --- Kelime bankası: kitaptan eklenen kelime ---
  await page.goto("/words?source=book");
  await expect(page.getByText("lantern").first()).toBeVisible();

  // --- PDF, yalnızca bu cihazda: Storage'a gitmez ---
  await page.goto("/library");
  const usageBefore = await page.getByTestId("storage-usage").textContent();
  await page.getByLabel("EPUB ya da PDF dosyası").setInputFiles(PDF);
  await page.getByLabel("Sadece bu cihazda sakla").check();
  await press(page.getByRole("button", { name: "Yükle" }));
  await expect(page.getByText("Kitap eklendi.")).toBeVisible({ timeout: 90_000 });
  const pdf = page.getByTestId("book-item").filter({ hasText: "The Lantern PDF" });
  await expect(pdf).toContainText("Yalnızca bu cihazda");
  await expect(page.getByTestId("storage-usage")).toHaveText(usageBefore ?? "");
  await press(pdf.getByRole("link", { name: "Oku" }));
  await expect(page.getByTestId("pdf-view")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("reading-progress")).toContainText("Sayfa 1/2", { timeout: 60_000 });
  // PDF metin katmanında kelimeye dokununca da sözlük açılır (lantern artık destede: kelime bankasından, SPEC 5.10).
  await expect(page.locator(".ef-pdf-text span").first()).toBeAttached({ timeout: 60_000 });
  await tapWord(page, ".ef-pdf-text", "lantern");
  await expect(sheet).toContainText("Kelime bankandan", { timeout: 60_000 });
  await expectSheetFits(page);
  await press(sheet.getByRole("button", { name: "Kapat" }));
  await press(page.getByRole("button", { name: "Sonraki sayfa" }).last());
  await expect(page.getByTestId("reading-progress")).toContainText("Sayfa 2/2");

  // --- Gutenberg (sahte): öneriden içe aktar, kapsama hesaplanır ---
  await page.goto("/library");
  await press(page.getByRole("button", { name: "İçe aktar: The Time Machine" }));
  await expect(page.getByText("Kitap içe aktarıldı.")).toBeVisible({ timeout: 90_000 });
  const tm = page.getByTestId("book-item").filter({ hasText: "The Time Machine" });
  await expect(tm.getByTestId("book-coverage")).toContainText("Tahmini kapsama", { timeout: 30_000 });
  await expect(page.getByTestId("suggestions").getByText("Kitaplığında")).toBeVisible();

  // --- Verilerimi indir: kitap kayıtları, okuma oturumları ve sözlük önbelleği ---
  const exported = (await (await page.request.get("/me/export")).json()) as { tables: Record<string, unknown[]> };
  expect(exported.tables.books?.length).toBe(3);
  expect(exported.tables.reading_sessions?.length).toBeGreaterThan(0);
  expect(exported.tables.word_lookups?.length).toBeGreaterThan(0);
  expect(exported.tables.manual_words?.some((w) => (w as { source?: string }).source === "book")).toBe(true);

  // --- Silme: kayıt, Storage dosyası ve yerel kopya ---
  await press(tm.getByRole("button", { name: "Sil" }));
  await press(tm.getByRole("button", { name: "Evet, sil" }));
  await expect(page.getByTestId("book-item").filter({ hasText: "The Time Machine" })).toHaveCount(0);
  await expect(page.getByTestId("book-item")).toHaveCount(2);
});

/**
 * Sözlük kartı ekranın içinde kalır: üstten taşmaz, yatay taşma yok (SPEC 5.10). Yatay ölçüm Chromium'da:
 * Windows'ta ekran ölçeği %100 değilse WebKit öykünmesi genişliği yanlış ölçer (e2e/mobile-360).
 */
async function expectSheetFits(page: Page) {
  if (!test.info().project.name.includes("chromium")) {
    await expect(page.getByTestId("word-sheet")).toBeVisible();
    return;
  }
  const box = await page.getByTestId("word-sheet").boundingBox();
  const vp = page.viewportSize();
  expect(box).not.toBeNull();
  if (!box || !vp) return;
  expect(box.y, "sözlük kartı üstten taşıyor").toBeGreaterThanOrEqual(0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "sözlük kartı yatay taşıyor").toBeLessThanOrEqual(vp.width + 1);
}
