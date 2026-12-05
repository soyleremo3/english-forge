import { test } from "@playwright/test";
import { advanceOneDay, expect, login, press, resetClock } from "./support/helpers";

// Günlük test + "Tarihi 1 gün ileri al" ile ertesi günün tekrarı (SPEC 5.4, 5.5).
// Geliştirici araçları gerektirir: yalnızca `npm run test:e2e:dev` ile (çalışan `npm run dev`e karşı) koşar.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

test("günlük test, sonra ertesi gün tekrar ve 'Bilemedim' döngüsü", async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);

  try {
    // --- Günlük test: bütün sorular yanlış, bir tanesine itiraz, kaydet ---
    await page.goto("/study/daily-test");
    await expect(page.getByRole("heading", { name: "Günlük test" })).toBeVisible();
    const save = page.getByRole("button", { name: "Kaydet" });
    for (let i = 0; i < 40 && !(await save.isVisible()); i++) {
      await page.locator("#quiz-answer").fill("x");
      await page.locator("#quiz-answer").press("Enter");
      await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
    }
    await expect(save).toBeVisible();
    await press(page.getByRole("button", { name: "Aslında doğruydu" }).first());
    await expect(page.getByText("İtiraz edildi — doğru sayıldı").first()).toBeVisible();
    await press(save);
    await expect(page.getByText(/Kaydedildi\. Puanın %\d+/)).toBeVisible({ timeout: 30_000 });

    await page.goto("/");
    const dailyRow = page.getByRole("link", { name: /Günlük test/ });
    await expect(dailyRow).toContainText("Tamamlandı");

    // --- Ertesi gün: geliştirici aracıyla tarihi ileri al ---
    await page.goto("/me");
    await expect(page.getByText("TEST", { exact: true })).toBeVisible();
    await advanceOneDay(page);
    await expect(page.getByText(/Geliştirici: tarih \+1 gün/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Tekrar/ })).toContainText("0/8");

    // --- Tekrar: ilk karta Bilemedim, kalanlara Bildim; 5 kartlık blokun en zor kartı yazılı (yanlış) ---
    // Yazılı kartın yeri zorluk ağırlığına göre değişir (SPEC 5.5, 5.11); ek turdaki kart sayısı buna göre sayılır.
    await page.goto("/study/review");
    await expect(page.getByText("1/8")).toBeVisible();
    let lapsed = 0;
    let typedCount = 0;
    for (let i = 0; i < 8; i++) {
      const input = page.locator("#quiz-answer");
      await expect(input.or(page.getByRole("button", { name: /Kartı çevir/ })).first()).toBeVisible();
      if (await input.isVisible()) {
        typedCount++;
        lapsed++;
        await input.fill("zz-yanlis");
        await input.press("Enter");
        await expect(page.getByText("Yanlış", { exact: true })).toBeVisible();
        await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
      } else {
        await page.keyboard.press(" ");
        await page.keyboard.press(i === 0 ? "1" : "2");
        if (i === 0) lapsed++;
      }
    }
    // 8 kartta 5'lik tam blok bir tane: tek yazılı soru.
    expect(typedCount).toBe(1);

    // Ek tur: Bilemedim denen ve yazılı soruda yanlış yapılan kartlar geri gelir.
    const left = new RegExp(`Bilemediklerin — ${lapsed} kart kaldı`);
    await expect(page.getByText(left)).toBeVisible();
    // Kayıtlar bitmeden sayfa yenilense de oturum ve bekleyen cevaplar korunur.
    await page.reload();
    await expect(page.getByText(left)).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press(" ");
    await page.keyboard.press("1"); // yine bilemedim → sona gider, döngüde kalır
    await expect(page.getByText(left)).toBeVisible();
    for (let i = 0; i < lapsed; i++) {
      await page.keyboard.press(" ");
      await page.keyboard.press("2");
    }
    await expect(page.getByText("✓ Tekrar bitti!")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Cevaplar kaydediliyor/)).toHaveCount(0, { timeout: 60_000 });

    await page.goto("/");
    const reviewRow = page.getByRole("link", { name: /Tekrar/ });
    await expect(reviewRow).toContainText("Tamamlandı");
    await expect(reviewRow).toContainText("8/8");
  } finally {
    await resetClock(page);
  }
});
