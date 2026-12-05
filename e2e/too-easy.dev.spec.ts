import { type Page, test } from "@playwright/test";
import { advanceOneDay, aiMock, assertMockActive, expect, login, press, resetClock } from "./support/helpers";

// "Çok kolay, bir daha sorma" + Geri al, oturum sonu tekrar, hızlı kontrol önerisi (SPEC 5.2a, 5.2b, 5.3, 5.5).
// Hazırlık (scripts/e2e-dev.ts, "too-easy" aşaması): seviye tespiti bitmiş, yapay zekâ açık (sahte mod), günün grubu
// sınavsız; bugünün planından sonra 10 "çok kolay" kelime eklenmiş (son 16 kelimenin 10'u kolay).

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

/**
 * 360 px'te yatay taşma yok; "Geri al" bildirimi ekranın içinde. Windows'ta WebKit öykünmesi genişliği yanlış
 * ölçtüğü için (ekran ölçeği) genişlik Chromium'da (360 px) ölçülür; iPhone'da akış yine baştan sona koşar.
 */
async function expectFits(page: Page) {
  if (page.context().browser()?.browserType().name() === "webkit") return;
  await page.waitForLoadState("networkidle");
  const { scrollWidth, width, offenders } = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > width + 1 && getComputedStyle(el).position !== "fixed";
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)} ${Math.round(el.getBoundingClientRect().right)}`);
    return { scrollWidth: document.documentElement.scrollWidth, width, offenders };
  });
  expect(scrollWidth, `yatay taşma (${offenders.join(", ")}) iç genişlik ${width}`).toBeLessThanOrEqual(width);
  const toast = page.getByTestId("undo-toast");
  if (await toast.isVisible()) {
    const box = await toast.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= width + 1).toBe(true);
  }
}

/** Bildirimdeki “lemma”yı okur. */
async function toastLemma(page: Page): Promise<string> {
  const text = (await page.getByTestId("undo-toast").innerText()) ?? "";
  const m = text.match(/“([^”]+)”/);
  if (!m) throw new Error(`Bildirimde kelime yok: ${text}`);
  return m[1];
}

test("çok kolay + geri al, oturum sonu tekrar, hızlı kontrol", async ({ page, context }) => {
  test.setTimeout(420_000);
  if (test.info().project.name.includes("chromium")) await page.setViewportSize({ width: 360, height: 780 });
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  try {
    // --- Hızlı kontrol önerisi: kart → 20 kelime → hepsini biliyorum → kaydet → "20 kelime daha?" ---
    await page.goto("/");
    const card = page.getByTestId("quick-check-card");
    await expect(card).toBeVisible();
    await expectFits(page);
    await press(card.getByRole("link", { name: "Başla" }));
    await expect(page.getByRole("heading", { name: "Bunları biliyor musun?" })).toBeVisible();
    await expect(page.getByTestId("quick-check-list").locator("li")).toHaveCount(20);
    await expectFits(page);
    await press(page.getByRole("button", { name: "Hepsini biliyorum" }).first());
    await expect(page.getByText("Bu sayfada 20 biliyorum")).toBeVisible();
    await press(page.getByRole("button", { name: "Kaydet" }));
    const result = page.getByTestId("quick-check-result");
    await expect(result).toContainText("20 kelimeden 20 tanesini biliyorsun.");
    await press(result.getByRole("button", { name: "20 kelime daha?" }));
    await expect(page.getByTestId("quick-check-list").locator("li")).toHaveCount(20);
    // İkinci turda az biliniyor (0/20): öneri 7 gün durur.
    await press(page.getByRole("button", { name: "Kaydet" }));
    await expect(result).toContainText("20 kelimeden 0 tanesini biliyorsun.");
    await expect(result).toContainText("Bir süre bu öneriyi göstermeyeceğiz");
    await press(result.getByRole("link", { name: "Bugün'e dön" }));
    await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible();
    await expect(card).toHaveCount(0);

    // --- Yeni kelime kartı: "Çok kolay" → bildirim → Geri al; tekrar bas → kelime bankasında görünür ---
    await page.goto("/study/new");
    const tooEasy = page.getByTestId("too-easy");
    await expect(tooEasy).toHaveText("Çok kolay, bir daha sorma");
    await press(tooEasy);
    const toast = page.getByTestId("undo-toast");
    await expect(toast).toContainText("artık sorulmayacak");
    await expectFits(page);
    const firstLemma = await toastLemma(page);
    await press(toast.getByRole("button", { name: "Geri al" }));
    await expect(toast).toHaveCount(0);
    await expect(page.getByText("Geri alınamadı")).toHaveCount(0);

    await press(tooEasy);
    await expect(toast).toContainText("artık sorulmayacak");
    const keptLemma = await toastLemma(page);

    // Kelime bankası: "Zaten biliyordum" filtresinde; detayda not ve "Geri al".
    await page.goto(`/words?q=${encodeURIComponent(keptLemma)}&status=known`);
    await press(page.getByRole("link", { name: new RegExp(keptLemma) }).first());
    const bank = page.getByTestId("too-easy-bank");
    await expect(bank).toContainText("Çok kolay olarak işaretledin");
    await expectFits(page);
    await press(bank.getByRole("button", { name: "Geri al (önceki duruma döndür)" }));
    await expect(page.getByText("Geri alındı.")).toBeVisible();
    await expect(bank).toHaveCount(0);
    expect(firstLemma.length).toBeGreaterThan(0);

    // --- Grup sınavı: ilk soruda "Çok kolay"; yanlışlar sonda bir daha sorulur ("Çok kolay" denen hariç) ---
    await page.goto("/study/quiz/1");
    const input = page.locator("#quiz-answer");
    const save = page.getByRole("button", { name: "Kaydet" });
    const retryHeading = page.getByText(/Yanlışları bir daha soralım · tur 1\/2/);
    let questions = 0;
    for (let i = 0; i < 20 && !(await retryHeading.isVisible()) && !(await save.isVisible()); i++) {
      await expect(input.or(retryHeading).or(save).first()).toBeVisible({ timeout: 30_000 });
      if ((await retryHeading.isVisible()) || (await save.isVisible())) break;
      await input.fill(`bilmem ${i}`);
      await input.press("Enter");
      if (i === 0) {
        await press(page.getByTestId("too-easy"));
        await expect(page.getByTestId("undo-toast")).toBeVisible();
        await expectFits(page);
      }
      questions++;
      await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
    }
    // Sahte kontrol hepsini reddeder → ek turda "Çok kolay" denen hariç bütün sorular.
    await expect(retryHeading).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Bu tur puanını değiştirmez")).toBeVisible();
    await expectFits(page);
    await expect(page.getByText(new RegExp(`^Soru 1/${questions - 1}$`))).toBeVisible();
    await input.fill("yine yanlis");
    await input.press("Enter");
    await expect(page.getByText("Yanlış", { exact: true })).toBeVisible();
    await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
    await press(page.getByRole("button", { name: "Atla", exact: true }));
    await expect(save).toBeVisible();
    // Puan yalnızca ilk cevaplardan: hepsi yanlış.
    await expect(page.getByText(new RegExp(`0/${questions} doğru`))).toBeVisible();
    await press(save);
    await expect(page.getByText(/Kaydedildi\. \+\d+ XP/)).toBeVisible({ timeout: 30_000 });

    // --- Ertesi gün tekrar: kart çevrilince "Çok kolay" → kart çıkar → Geri al → kart geri gelir ---
    await advanceOneDay(page);
    await expect(page.getByText(/Geliştirici: tarih \+1 gün/)).toBeVisible();
    await page.goto("/study/review");
    const progress = page.getByText(/^1\/\d+$/);
    await expect(progress).toBeVisible();
    const total = Number((await progress.textContent())?.split("/")[1]);
    await page.keyboard.press(" ");
    await press(page.getByTestId("too-easy"));
    await expect(page.getByTestId("undo-toast")).toContainText("artık sorulmayacak");
    await expect(page.getByText(new RegExp(`^1/${total - 1}$`))).toBeVisible();
    await expectFits(page);
    await press(page.getByTestId("undo-toast").getByRole("button", { name: "Geri al" }));
    await expect(page.getByText(new RegExp(`^1/${total}$`))).toBeVisible();
  } finally {
    await resetClock(page);
    await context.clearCookies({ name: "ef-ai-mock" });
  }
});
