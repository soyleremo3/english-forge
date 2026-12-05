import { test } from "@playwright/test";
import { addDays, isoWeekday } from "../src/lib/time";
import { advanceDays, aiMock, assertMockActive, expect, login, press, resetClock, studyDate } from "./support/helpers";

// Günlük yazı (SPEC 7.3), hata defteri ve "Hatalarımdan çalış" (SPEC 7.4), Bugün'deki yeni görevler (SPEC 4).
// Gemini HİÇ çağrılmaz: `ef-ai-mock` çerezi sahte cevabı açar. Sahte kural: "a apple" → "an apple" (article),
// tek başına "i" → "I", cümle başı büyük harf; alıştırmada cevap "dogru <n>". Hazırlık (scripts/e2e-dev.ts,
// "writing" aşaması): yapay zekâ açık, seviye tespiti yapılmış, hata defteri ve yazılar boş.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const PAIR = "today i went to school with my friend. i ate a apple in the morning. ";
const SHORT = PAIR.repeat(4).trim(); // 60 kelime
const LONG = `${PAIR.repeat(10)}it was a good day.`.trim(); // 155 kelime
const DRAFT_KEY = "ef-journal-draft-v1";

test("günlük yazı, hata defteri, hatalarımdan çalış ve Bugün görevleri", async ({ page, context }) => {
  test.setTimeout(420_000);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  try {
    // --- Editör: kelime sayacı, taslak yenilemede kalır ---
    await page.goto("/journal");
    const body = page.getByLabel("Metin");
    await body.fill(SHORT);
    await expect(page.getByTestId("journal-word-count")).toHaveText("60 kelime");
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) ?? "", DRAFT_KEY)).toContain("apple");
    await page.reload();
    await expect(body).toHaveValue(SHORT);
    await expect(page.getByText("Kaldığın taslak geri yüklendi.")).toBeVisible();

    // --- Anahtar kapalı: metin yapay zekâya gitmez, yalnızca kaydedilir (+30 XP, görev tamam) ---
    const send = page.getByLabel("Yapay zekâya gönder");
    await expect(send).toBeChecked();
    await send.uncheck();
    await expect(page.getByText(/Kişisel bilgi yazma/)).toBeVisible();
    await press(page.getByRole("button", { name: "Kaydet", exact: true }));
    await expect(page).toHaveURL(/\/journal\/\d+/, { timeout: 60_000 });
    await expect(page.getByText("Kaydedildi. +30 XP")).toBeVisible();
    await expect(page.getByText("Bu yazı yapay zekâya gönderilmedi.")).toBeVisible();
    const firstEntry = page.url().replace(/\?.*$/, "");
    expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull();

    await page.goto("/me/settings");
    await expect(page.getByTestId("ai-usage")).toContainText("Uygulamanın günlük sınırı: 0 /");

    // --- Sonradan gönder: TEK istek, fark görünümü, 3–5 hata, band yok (150 kelimeden kısa) ---
    await page.goto(firstEntry);
    await press(page.getByRole("button", { name: "Yapay zekâya gönder ve geri bildirim al" }));
    const feedback = page.getByTestId("journal-feedback");
    await expect(feedback).toBeVisible({ timeout: 60_000 });
    await expect(feedback.locator("ins").first()).toBeVisible();
    await expect(feedback.locator("del").first()).toBeVisible();
    await expect(feedback.getByText("En önemli hatalar")).toBeVisible();
    await expect(feedback.locator("ul li")).toHaveCount(4);
    await expect(page.getByTestId("journal-band")).toHaveCount(0);

    // --- Konu öner (yapay zekâdan) ve uzun yazı: tahmini band "resmi değildir" ---
    await page.goto("/journal");
    await press(page.getByRole("button", { name: "Konu öner" }));
    await expect(page.getByTestId("journal-topic")).toContainText("yapay zekâdan");
    await expect(page.getByTestId("journal-topic")).toContainText("Mock topic");
    await press(page.getByRole("button", { name: "Başlık yap" }));
    await expect(page.getByLabel("Başlık (isteğe bağlı)")).toHaveValue(/Mock topic/);
    await body.fill(LONG);
    await expect(page.getByTestId("journal-word-count")).toHaveText("155 kelime");
    await press(page.getByRole("button", { name: "Kaydet ve geri bildirim al" }));
    await expect(page).toHaveURL(/\/journal\/\d+/, { timeout: 60_000 });
    await expect(page.getByText("Kaydedildi.", { exact: true })).toBeVisible();
    await expect(page.getByTestId("journal-band")).toContainText("Resmi değildir");
    await expect(page.getByTestId("better-words")).toContainText("good");

    await page.goto("/journal");
    await expect(page.getByTestId("journal-history").locator("li")).toHaveCount(2);

    await page.goto("/");
    await expect(page.getByRole("link", { name: /Günlük yazı/ })).toContainText("Tamamlandı");
    await expect(page.getByRole("link", { name: /Günlük yazı/ })).toContainText("isteğe bağlı");

    // --- Hata defteri: aynı hata iki yazıda → 2 kez; kategori filtresi ---
    await page.goto("/errors");
    const list = page.getByTestId("error-list");
    const article = list.locator("li").filter({ hasText: "a apple" });
    await expect(article).toHaveCount(1);
    await expect(article.getByTestId("times-seen")).toHaveText("2 kez");
    await press(page.getByRole("link", { name: /Yazım/ }));
    await expect(page).toHaveURL(/category=spelling/);
    await expect(list.locator("li").filter({ hasText: "a apple" })).toHaveCount(0);
    await expect(list.locator("li").first()).toContainText("Yazım");

    // --- Çarşamba: Bugün'de "Hata tekrarı" (isteğe bağlı) çıkar ---
    const today = await studyDate(page);
    const toWednesday = (3 - isoWeekday(today) + 7) % 7;
    if (toWednesday > 0) await advanceDays(page, toWednesday, addDays(today, toWednesday));
    const errorTask = page.getByRole("link", { name: /Hata tekrarı/ });
    await expect(errorTask).toContainText("isteğe bağlı");
    await press(errorTask);

    // --- Hatalarımdan çalış (yapay zekâ): 8 soru, 7 doğru → 7·3 + 20 = 41 XP ---
    await expect(page.getByRole("heading", { name: "Hatalarımdan çalış" })).toBeVisible();
    await press(page.getByRole("button", { name: "Alıştırmayı başlat" }));
    for (let i = 0; i < 8; i++) {
      await expect(page.getByTestId("practice-prompt")).toContainText(`Mock ${i + 1}`);
      const input = page.locator("#quiz-answer");
      await input.fill(i < 7 ? `Dogru ${i + 1}.` : "yanlis");
      await input.press("Enter");
      await expect(page.getByText(i < 7 ? "Doğru!" : "Yanlış", { exact: true })).toBeVisible();
      await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
    }
    await expect(page.getByTestId("practice-score")).toHaveText("7/8 doğru · %88");
    await press(page.getByRole("button", { name: "Kaydet" }));
    await expect(page.getByText("Kaydedildi. +41 XP")).toBeVisible();

    await page.goto("/");
    await expect(page.getByRole("link", { name: /Hata tekrarı/ })).toContainText("Tamamlandı");

    // --- Yapay zekâ cevap vermezse: kendi hatalı cümleni düzeltip yeniden yazarsın ---
    await aiMock(context, page, "fail");
    await page.goto("/errors/practice");
    await press(page.getByRole("button", { name: "Yeni alıştırma" }));
    await press(page.getByRole("button", { name: "Alıştırmayı başlat" }));
    await expect(page.getByText(/Yapay zekâ şu an çalışmadı. Biraz sonra tekrar dene. Kendi hatalı cümlelerinle devam ediyorsun/)).toBeVisible();
    await expect(page.getByTestId("practice-prompt")).toHaveText("i ate a apple in the morning.");
    await page.locator("#quiz-answer").fill("I ate an apple in the morning.");
    await page.locator("#quiz-answer").press("Enter");
    await expect(page.getByText("Doğru!", { exact: true })).toBeVisible();
  } finally {
    await resetClock(page);
    await context.clearCookies({ name: "ef-ai-mock" });
  }
});
