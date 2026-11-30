import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";

// Aşama 2 yapay zekâ akışları (SPEC 5.6, 5.7, 7.1, 7.2). Gemini HİÇ çağrılmaz: geliştirmede `ef-ai-mock` çerezi
// sahte cevabı açar ("ok" = sahte cevap, "fail" = Gemini hatası gibi). Sahte kural: cevapta "dogru" geçerse kabul;
// cümle hedef kelimeyi içerip noktayla biterse doğru. Hazırlık (scripts/e2e-dev.ts, "ai" aşaması): yapay zekâ açık,
// her tekrar kartı yazılı, günün grubu (8 kelime) henüz sınavsız.

const email = process.env.E2E_EMAIL ?? "";
const password = process.env.E2E_PASSWORD ?? "";

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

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

async function aiMock(context: BrowserContext, page: Page, value: "ok" | "fail") {
  await context.addCookies([{ name: "ef-ai-mock", value, url: new URL(page.url()).origin }]);
}

/** Sınavın bütün sorularını cevaplar; i. soruya answerFor(i) yazılır. */
async function answerAll(page: Page, answerFor: (i: number) => string, stopAt: Locator) {
  const input = page.locator("#quiz-answer");
  for (let i = 0; i < 40; i++) {
    // Son sorudan sonra önce "kontrol ediyor" görünür; kontrol bitince Kaydet çıkar.
    await expect(input.or(stopAt)).toBeVisible({ timeout: 30_000 });
    if (await stopAt.isVisible()) return;
    await input.fill(answerFor(i));
    await input.press("Enter");
    await expect(page.getByText(/Emin değilim/)).toBeVisible();
    await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
  }
}

test("yapay zekâ: sınav sonu toplu kontrol, hata modu, cümle kontrolü, tekrar, kullanım sayacı", async ({ page, context }) => {
  test.setTimeout(300_000);
  await login(page);
  await aiMock(context, page, "ok");

  try {
    // --- Grup sınavı: bütün cevaplar belirsiz; yarısı "dogru" (kabul), yarısı ret ---
    await page.goto("/study/quiz/1");
    const save = page.getByRole("button", { name: "Kaydet" });
    await answerAll(page, (i) => (i % 2 === 0 ? `dogru ${i}` : `bilmem ${i}`), save);
    await expect(save).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Yapay zekânın kabul ettikleri")).toBeVisible();
    await expect(page.getByText(/Yapay zekâ kabul etmedi: Sahte kontrol/).first()).toBeVisible();
    await expect(page.getByText("4/8 doğru · %50")).toBeVisible();
    await press(save);
    await expect(page.getByText(/Kaydedildi\. \+\d+ XP/)).toBeVisible({ timeout: 30_000 });

    // --- Günlük test, Gemini hatası: "yarın tekrar dene", belirsizler yanlış, itiraz çalışır ---
    await aiMock(context, page, "fail");
    await page.goto("/study/daily-test");
    await expect(page.getByRole("heading", { name: "Günlük test" })).toBeVisible();
    await answerAll(page, (i) => `yanlis ${i}`, save);
    await expect(save).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/yarın tekrar dene/).first()).toBeVisible();
    await press(page.getByRole("button", { name: "Aslında doğruydu" }).first());
    await expect(page.getByText("İtiraz edildi — doğru sayıldı").first()).toBeVisible();
    await press(save);
    await expect(page.getByText(/Kaydedildi\. Puanın %\d+/)).toBeVisible({ timeout: 30_000 });

    // --- Cümleler: TEK istekte kontrol, fark görünümü, doğru cümleye +5 XP ---
    await aiMock(context, page, "ok");
    await page.goto("/sentences");
    await expect(page.getByText(/Doğru bulunan her cümle \+5 XP/)).toBeVisible();
    const boxes = page.locator("form").filter({ has: page.locator("textarea") });
    const lemma = (i: number) => boxes.nth(i).locator("label span[lang=en]").innerText();
    await boxes.nth(0).locator("textarea").fill(`I use the word ${await lemma(0)} here.`);
    await press(boxes.nth(0).getByRole("button", { name: "Kaydet" }));
    await expect(page.getByText("Bugün 1/3 cümle")).toBeVisible();
    await boxes.nth(1).locator("textarea").fill(`i like ${await lemma(1)}`);
    await press(boxes.nth(1).getByRole("button", { name: "Kaydet" }));
    await expect(page.getByText("Bugün 2/3 cümle")).toBeVisible();
    await press(page.getByRole("button", { name: "Cümlelerimi kontrol et (2)" }));
    await expect(page.getByText("Kontrol bitti. +5 XP")).toBeVisible({ timeout: 30_000 });
    const feedback = page.getByTestId("sentence-feedback");
    await expect(feedback).toHaveCount(2);
    await expect(feedback.nth(0)).toContainText("Puan: 5/5");
    await expect(feedback.nth(1)).toContainText("Düzeltilmeli");
    await expect(feedback.nth(1).locator("ins").first()).toBeVisible();
    await expect(feedback.nth(1).locator("del").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Cümlelerimi kontrol et/ })).toHaveCount(0);
    // Yenilenince geri bildirim veritabanından gelir.
    await page.reload();
    await expect(page.getByTestId("sentence-feedback")).toHaveCount(2);

    // --- Ayarlar: bugünkü kullanım sayacı (3 istek: sınav, günlük test hatası, cümleler) ---
    await page.goto("/me/settings");
    await expect(page.getByTestId("ai-usage")).toContainText("Bugünkü yapay zekâ kullanımı: 3 /");
    await expect(page.getByLabel("Yapay zekâ özellikleri açık")).toBeChecked();

    // --- Ertesi gün tekrar: her kart yazılı; belirsizler ana tur sonunda TEK istekte ---
    await page.goto("/me");
    await press(page.getByRole("button", { name: "Tarihi 1 gün ileri al" }));
    await expect(page.getByText(/Geliştirici: tarih \+1 gün/)).toBeVisible();
    await page.goto("/study/review");
    for (let i = 0; i < 8; i++) {
      const input = page.locator("#quiz-answer");
      await expect(input).toBeVisible();
      await input.fill(i < 4 ? `evet dogru ${i}` : `hayir ${i}`);
      await input.press("Enter");
      await expect(page.getByText(/tekrar turu bitince yapay zekâ kontrol edecek/)).toBeVisible();
      await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
    }
    await expect(page.getByRole("heading", { name: "Yazılı soruların kontrolü" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/✓ Yapay zekâ kabul etti/)).toHaveCount(4);
    await press(page.getByRole("button", { name: "Devam" }));
    // Reddedilen 4 kart ek tura girer (FSRS'e Again olarak işlendi).
    await expect(page.getByText(/Bilemediklerin — 4 kart kaldı/)).toBeVisible();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press(" ");
      await page.keyboard.press("2");
    }
    await expect(page.getByText("✓ Tekrar bitti!")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Cevaplar kaydediliyor/)).toHaveCount(0, { timeout: 60_000 });
  } finally {
    await page.goto("/me");
    const back = page.getByRole("button", { name: "Gerçek tarihe dön" });
    if (await back.isVisible()) await press(back);
    await context.clearCookies({ name: "ef-ai-mock" });
  }
});
