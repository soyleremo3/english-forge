import { readFileSync } from "node:fs";
import { type Page, test } from "@playwright/test";
import { expect, login, press, tapWord } from "./support/helpers";

// AP sınavları, AP-1 (docs/AP_SPEC.md): kayıt kartı, /ap ana ekranı, kavram kartları, pratik + oturum sonu tekrar,
// Bugün'deki AP görevi, Yanlışlarım ve yalnızca yanlışlardan pratik, sözlük kuralı ve 360 px taşma.
// Yapay zekâ kullanılmaz. Doğru şıklar repodaki doğrulanmış soru dosyalarından okunur.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const answers = new Map<string, number>(
  [1, 2, 3, 4].flatMap((u) =>
    (JSON.parse(readFileSync(`data/ap/csa/mcq-u${u}.json`, "utf8")) as { id: string; answer: number }[]).map(
      (q) => [q.id, q.answer] as const,
    ),
  ),
);

/** Next önceki sayfaları gizli tutabilir: görünen öğe seçilir. */
const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });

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

async function expectNoSheetAfterTap(page: Page, scope: string) {
  await tapWord(page, scope, "*");
  await page.waitForTimeout(400);
  await expect(page.getByTestId("word-sheet")).toHaveCount(0);
}

async function closeSheet(page: Page) {
  await press(page.getByTestId("word-sheet").getByRole("button", { name: "Kapat" }));
  await expect(page.getByTestId("word-sheet")).toHaveCount(0);
}

/** Şu anki soruyu cevaplar: doğru ya da bilerek yanlış şık. */
async function answerCurrent(page: Page, correct: boolean): Promise<string> {
  const q = vis(page, "ap-question");
  await expect(q).toBeVisible();
  const id = (await q.getAttribute("data-question-id")) ?? "";
  const right = answers.get(id);
  if (right === undefined) throw new Error(`Bilinmeyen soru: ${id}`);
  const pick = correct ? right : (right + 1) % 4;
  await press(vis(page, `ap-choice-${pick}`));
  await press(vis(page, "ap-check"));
  await expect(vis(page, "ap-feedback")).toBeVisible();
  return id;
}

test("AP-1: kayıt kartı, ana ekran, kartlar, pratik + tekrar turu, Bugün görevi, Yanlışlarım", async ({ page }) => {
  test.setTimeout(900_000);
  await login(page);

  // Bugün: kayıt kartı ve isteğe bağlı AP görevi.
  await expect(vis(page, "ap-registration")).toBeVisible();
  await expect(page.locator("li").filter({ has: page.getByText("AP", { exact: true }) })).toContainText("isteğe bağlı");

  // Çalış'taki AP grubu → ana ekran.
  await page.goto("/study");
  await press(page.getByRole("link", { name: /AP ana ekranı/ }));
  await expect(vis(page, "ap-countdown")).toContainText("Sınava");
  await expect(vis(page, "ap-last-verified")).toHaveText("Son doğrulama: 5 Aralık 2026");
  await expect(vis(page, "ap-registration")).toBeVisible();
  await expect(vis(page, "ap-plan").locator("li").first()).toBeVisible();
  await expectNoOverflow(page, "ap");

  // Kavram kartları: 5 yeni kart (ap_daily_new). Kodda sözlük kapalı, açıklamada açık.
  await page.goto("/ap/cards");
  await expect(vis(page, "ap-card")).toBeVisible();
  await press(vis(page, "ap-card-flip"));
  await expect(vis(page, "ap-card-back")).toBeVisible();
  await expectNoOverflow(page, "ap-cards");
  if (await page.locator('[data-testid="ap-card-back"] [data-testid="code-block"]').count()) {
    await expectNoSheetAfterTap(page, '[data-testid="ap-card-back"] [data-testid="code-block"]');
  }
  await tapWord(page, '[data-testid="ap-card-back"] p[lang="en"]', "*");
  await expect(page.getByTestId("word-sheet")).toBeVisible();
  await closeSheet(page);
  for (let i = 0; i < 5; i++) {
    if (i > 0) await press(vis(page, "ap-card-flip"));
    await press(vis(page, "ap-card-good"));
  }
  await expect(vis(page, "ap-cards-done")).toBeVisible();

  // Pratik: Ünite 1, 10 soru. İlk soru bilerek yanlış, gerisi doğru.
  await page.goto("/ap/practice");
  await expect(vis(page, "ap-setup")).toBeVisible();
  await vis(page, "ap-setup").locator('select[name="unit"]').selectOption("1");
  await press(vis(page, "ap-start"));
  await expect(vis(page, "ap-progress")).toHaveText("Soru 1/10");
  // Cevaptan önce soru metninde ve kodda sözlük kapalı.
  await expectNoSheetAfterTap(page, '[data-testid="ap-question"] p[lang="en"]');
  if (await page.locator('[data-testid="ap-question"] [data-testid="code-block"]').count()) {
    await expectNoSheetAfterTap(page, '[data-testid="ap-question"] [data-testid="code-block"]');
  }
  await expectNoOverflow(page, "ap-practice");
  const wrongId = await answerCurrent(page, false);
  await expect(vis(page, "ap-feedback")).toContainText("Yanlış");
  // Açıklamada sözlük açık.
  await tapWord(page, '[data-testid="ap-explanation"]', "*");
  await expect(page.getByTestId("word-sheet")).toBeVisible();
  await closeSheet(page);
  await press(vis(page, "ap-next"));

  // Yenileyince kaldığı yerden devam eder.
  await expect(vis(page, "ap-progress")).toHaveText("Soru 2/10");
  await page.reload();
  await expect(vis(page, "ap-progress")).toHaveText("Soru 2/10", { timeout: 60_000 });

  for (let i = 2; i <= 10; i++) {
    await answerCurrent(page, true);
    await press(vis(page, "ap-next"));
  }
  // Oturum sonu tekrar turu: yalnızca yanlış soru, puana girmez.
  await expect(vis(page, "ap-progress")).toHaveText("Tekrar turu 1 · 1 soru · puana girmez");
  await expect(vis(page, "ap-question")).toHaveAttribute("data-question-id", wrongId);
  await answerCurrent(page, true);
  await press(vis(page, "ap-next"));
  await expect(vis(page, "ap-score")).toHaveText("10 sorudan 9 doğru");

  // Bugün: AP görevi tamam (10 soruluk pratik bitti, vadesi gelen AP kartı yok).
  await page.goto("/");
  const apTask = page.locator("li").filter({ has: page.getByText("AP", { exact: true }) });
  await expect(apTask).toContainText("Tamamlandı");

  // Yanlışlarım: bir soru; Ünite 2 filtresinde boş.
  await page.goto("/ap/mistakes");
  await expect(vis(page, "ap-mistakes-list").locator("li")).toHaveCount(1);
  await expectNoOverflow(page, "ap-mistakes");
  await press(vis(page, "ap-mistakes-tabs").getByRole("link", { name: /Ünite 2/ }));
  await expect(vis(page, "ap-mistakes-empty")).toBeVisible();
  await press(vis(page, "ap-mistakes-tabs").getByRole("link", { name: /Hepsi/ }));
  await press(vis(page, "ap-mistakes-start"));
  await press(page.getByRole("button", { name: "Başla" }));
  await expect(vis(page, "ap-question")).toHaveAttribute("data-question-id", wrongId);
  await answerCurrent(page, true);
  await press(vis(page, "ap-next"));
  await expect(vis(page, "ap-score")).toHaveText("1 sorudan 1 doğru");
  await page.goto("/ap/mistakes");
  await expect(vis(page, "ap-mistakes-empty")).toBeVisible();

  // Kaynaklar: resmi ve yardımcı etiketler, son doğrulama.
  await page.goto("/ap/resources");
  await expect(vis(page, "ap-resource").first()).toBeVisible();
  await expect(page.getByText("Yardımcı", { exact: true }).first()).toBeVisible();
  await expectNoOverflow(page, "ap-resources");

  // "Kaydoldum" kartı kaldırır (Bugün'de de).
  await page.goto("/ap");
  await press(vis(page, "ap-registered"));
  await expect(page.getByTestId("ap-registration")).toHaveCount(0, { timeout: 60_000 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible();
  await expect(page.getByTestId("ap-registration")).toHaveCount(0);
});
