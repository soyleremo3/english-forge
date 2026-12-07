import { readFileSync } from "node:fs";
import { type Locator, type Page, test } from "@playwright/test";
import { expect, login, press, tapWord } from "./support/helpers";

// Almanca (docs/DE_SPEC.md): Bugün'deki zorunlu Almanca görevi, /german ana ekranı, FSRS tekrarı, grup çalışması +
// grup sınavı, artikel alıştırması, görev bitişi ve "Biraz daha çalış", Almanca sözlük, Kelimeler EN | DE, 360 px.
// Yapay zekâ kullanılmaz. Doğru cevaplar repodaki doğrulanmış data/de/words.json dosyasından okunur.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

type DeWord = { lemma: string; pos: string; genders?: string[] | null; plural_only?: boolean; tr_meanings: { text: string }[] };
const ARTICLE: Record<string, string> = { m: "der", f: "die", n: "das" };
const words = (JSON.parse(readFileSync("data/de/words.json", "utf8")) as { words: DeWord[] }).words;
const articlesOf = (w: DeWord) => (w.pos !== "noun" ? [] : w.plural_only ? ["die"] : (w.genders ?? []).map((g) => ARTICLE[g] ?? ""));
const display = (w: DeWord) => [articlesOf(w)[0], w.lemma].filter(Boolean).join(" ");
const meaningText = (w: DeWord) => w.tr_meanings.map((m) => m.text).join(", ");
/** Türkçe anlamlar → Almanca cevap; Almanca gösterim → Türkçe cevap. */
const byMeaning = new Map(words.map((w) => [meaningText(w), display(w)]));
const byDisplay = new Map(words.map((w) => [display(w), w.tr_meanings[0]?.text ?? ""]));
const articleOfLemma = new Map(words.map((w) => [w.lemma, articlesOf(w)[0] ?? ""]));

const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });

type LessonEx = { id: string; type: "fill" | "choice"; a: string[] | number; c?: string[] };
const lessons = (JSON.parse(readFileSync("data/de/grammar.json", "utf8")) as { lessons: { id: string; exercises: LessonEx[] }[] }).lessons;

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

async function answer(page: Page, text: string) {
  const input = vis(page, "de-answer");
  await input.fill(text);
  await press(page.getByRole("button", { name: "Kontrol et" }).filter({ visible: true }));
  await expect(vis(page, "de-feedback")).toBeVisible();
}

async function next(page: Page) {
  await press(page.getByRole("button", { name: /^(Sonraki|Sonuçları gör)$/ }).filter({ visible: true }));
}

async function germanRow(page: Page): Promise<Locator> {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible({ timeout: 60_000 });
  return page.locator("li").filter({ has: page.getByText("Almanca", { exact: true }) });
}

test("Almanca: Bugün görevi, tekrar, grup çalışması + sınav, artikel alıştırması, Biraz daha çalış, sözlük", async ({ page }) => {
  test.setTimeout(900_000);
  await login(page);

  // Bugün: Almanca görevi her gün görünür ve varsayılan olarak zorunludur.
  const row = await germanRow(page);
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("isteğe bağlı");
  await expect(row).not.toContainText("Tamamlandı");

  // Çalış → Almanca grubu → ana ekran.
  await page.goto("/study");
  await press(page.getByRole("link", { name: /Almanca ana ekranı/ }));
  await expect(vis(page, "de-today")).toBeVisible({ timeout: 60_000 });
  await expect(vis(page, "de-task-state")).toHaveAttribute("data-done", "false");
  await expect(vis(page, "de-plan")).toContainText("Goethe");
  await expectNoOverflow(page, "/german");

  // Tekrar: önceden öğrenilmiş 2 kart bugün vadeli.
  await press(vis(page, "de-review"));
  for (let i = 0; i < 12; i++) {
    const card = vis(page, "de-review-card");
    const done = vis(page, "de-review-done");
    // Kart, yazılı soru ya da bitiş ekranından biri çizilene kadar bekle.
    await expect(card.or(vis(page, "de-answer")).or(done)).toBeVisible();
    if (await done.isVisible()) break;
    if (await card.isVisible()) {
      await press(card);
      await press(vis(page, "de-grade-good"));
      continue;
    }
    const input = vis(page, "de-answer");
    await expect(input).toBeVisible();
    const prompt = (await page.locator('[lang="tr"].text-2xl').filter({ visible: true }).first().innerText()).trim();
    await answer(page, byMeaning.get(prompt) ?? "x");
    await next(page);
  }
  await expect(vis(page, "de-review-done")).toBeVisible();
  await expect(vis(page, "de-review-done")).toContainText("2 Almanca kart");
  await expectNoOverflow(page, "/german/review");

  // Yeni kelimeler: kart turu ("Çok kolay" bir kez), sonra grup sınavı.
  await page.goto("/german");
  await press(vis(page, "de-learn"));
  const firstCard = vis(page, "de-card");
  await expect(firstCard).toBeVisible({ timeout: 60_000 });
  const before = await firstCard.locator("p.text-3xl").innerText();
  await press(page.getByRole("button", { name: "Çok kolay, bir daha sorma" }));
  await expect(firstCard.locator("p.text-3xl")).not.toHaveText(before);
  await expectNoOverflow(page, "/german/learn");

  // Dokununca anlam: kartın arkasındaki Almanca örnek cümle (yalnızca Almanca bankada aranır).
  await press(firstCard);
  await tapWord(page, '[data-testid="de-card"] [data-tappable="german"]', "*");
  const sheet = page.getByTestId("word-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).not.toContainText("yapay zekâ kapalı");
  await press(sheet.getByRole("button", { name: "Kapat" }));
  await expect(sheet).toHaveCount(0);
  await press(vis(page, "de-knew"));

  for (let i = 0; i < 20; i++) {
    await expect(vis(page, "de-start-quiz").or(vis(page, "de-card"))).toBeVisible();
    if (await vis(page, "de-start-quiz").isVisible()) break;
    await press(vis(page, "de-card"));
    await press(vis(page, "de-knew"));
  }
  await press(vis(page, "de-start-quiz"));

  for (let i = 0; i < 10; i++) {
    const prompt = vis(page, "de-quiz-prompt");
    await expect(prompt).toBeVisible();
    const text = (await prompt.innerText()).trim();
    const toGerman = (await prompt.getAttribute("lang")) === "tr";
    // İlk soru bilerek yanlış: sonuç paneli ve doğru cevap görünür.
    const reply = i === 0 ? "zzzz" : toGerman ? (byMeaning.get(text) ?? "x") : (byDisplay.get(text) ?? "x");
    await answer(page, reply);
    if (i === 0) await expect(vis(page, "de-feedback")).toHaveAttribute("data-result", "wrong");
    await next(page);
  }
  const result = vis(page, "de-quiz-result");
  await expect(result).toContainText("Kaydedildi");

  // Artikel alıştırması: 10 soru, hepsi doğru.
  await page.goto("/german");
  await press(vis(page, "de-practice-article"));
  for (let i = 0; i < 10; i++) {
    const prompt = vis(page, "de-practice-prompt");
    await expect(prompt).toBeVisible({ timeout: 60_000 });
    const lemma = (await prompt.innerText()).trim();
    if (i === 0) await expectNoOverflow(page, "/german/practice");
    await press(vis(page, `de-article-${articleOfLemma.get(lemma) || "der"}`));
    await expect(vis(page, "de-feedback")).toHaveAttribute("data-result", "correct");
    await next(page);
  }
  await expect(vis(page, "de-practice-result")).toContainText("10/10 doğru");
  await expect(vis(page, "de-practice-result")).toContainText("Kaydedildi");

  // Görev bitti: ana ekranda "Biraz daha çalış", Bugün'de Almanca görevi tamam.
  await page.goto("/german");
  await expect(vis(page, "de-task-state")).toHaveAttribute("data-done", "true", { timeout: 60_000 });
  await expect(vis(page, "de-more")).toBeVisible();
  await expect(vis(page, "de-more")).toContainText("tahmini");
  await expect(await germanRow(page)).toContainText("Tamamlandı");

  // Ek grup: yeni 5 kelime, kart turu açılır.
  await page.goto("/german");
  await press(vis(page, "de-extra-group"));
  await expect(vis(page, "de-card")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { name: /Ek grup 1/ })).toBeVisible();

  // Ek tekrar (FSRS'e yazılmaz): alıştırma ekranı açılır.
  await page.goto("/german/practice?kind=review");
  await expect(vis(page, "de-practice-prompt")).toBeVisible({ timeout: 60_000 });

  // Kelimeler: İngilizce liste Almanca listeyi göstermez; DE seçicide Almanca liste, renkli artikel.
  await page.goto("/words");
  await expect(vis(page, "words-lang-en")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("words-de-list")).toHaveCount(0);
  await press(vis(page, "words-lang-de"));
  const deList = vis(page, "words-de-list");
  await expect(deList).toBeVisible({ timeout: 60_000 });
  await expect(deList.locator(".text-article-der, .text-article-die, .text-article-das").first()).toBeVisible();
  await expectNoOverflow(page, "/words?lang=de");
});

test("Almanca: dilbilgisi dersi, seviye tespiti, kaynaklar", async ({ page }) => {
  test.setTimeout(600_000);
  await login(page);

  // Ana ekrandaki bağlantılar.
  await page.goto("/german");
  await expect(vis(page, "de-link-grammar")).toContainText(`0/${lessons.length} ders`, { timeout: 60_000 });
  await expect(vis(page, "de-link-placement")).toContainText("Bildiğin kelimeleri işaretle");

  // Ders: kural tablosu, sözlüğe açık örnekler, 6 soruluk alıştırma (1 yanlış).
  await press(vis(page, "de-link-grammar"));
  await expect(vis(page, "de-lessons")).toBeVisible({ timeout: 60_000 });
  await press(vis(page, "de-lesson-akkusativ"));
  await expect(vis(page, "de-lesson-table")).toBeVisible({ timeout: 60_000 });
  await expectNoOverflow(page, "/german/grammar/akkusativ");
  await tapWord(page, '[data-testid="de-lesson-examples"]', "Tisch");
  const sheet = page.getByTestId("word-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Tisch");
  await press(sheet.getByRole("button", { name: "Kapat" }));
  await expect(sheet).toHaveCount(0);

  const lesson = lessons.find((l) => l.id === "akkusativ");
  if (!lesson) throw new Error("akkusativ dersi yok");
  await press(vis(page, "de-lesson-start"));
  for (const [i, ex] of lesson.exercises.entries()) {
    await expect(vis(page, "de-lesson-prompt")).toBeVisible({ timeout: 60_000 });
    // Cevaptan önce soru sözlüğe kapalı.
    await expect(vis(page, "de-lesson-prompt").locator("[data-tappable]")).toHaveCount(0);
    if (ex.type === "choice") await press(vis(page, `de-lesson-choice-${ex.a as number}`));
    else await answer(page, i === 0 ? "zzzz" : ((ex.a as string[])[0] ?? ""));
    await expect(vis(page, "de-lesson-why")).toBeVisible();
    await next(page);
  }
  const total = lesson.exercises.length;
  const score = Math.round((100 * (total - 1)) / total);
  await expect(vis(page, "de-lesson-result")).toContainText(`${total - 1}/${total} doğru (%${score})`, { timeout: 60_000 });
  await expect(vis(page, "de-lesson-result")).toContainText("Kaydedildi");
  await page.goto("/german/grammar");
  await expect(vis(page, "de-lesson-akkusativ")).toContainText(`en iyi %${score}`, { timeout: 60_000 });
  await page.goto("/errors");
  await expect(page.getByText("Nominativ ve Akkusativ").first()).toBeVisible({ timeout: 60_000 });

  // Seviye tespiti: 30'lu sayfa, işaret otomatik kaydedilir, kaldığı sayfa ana ekranda.
  await page.goto("/german/placement");
  await expect(page.getByText("Sayfa 1/10")).toBeVisible({ timeout: 60_000 });
  const knowButtons = page.getByRole("button", { name: "Biliyorum", exact: true }).filter({ visible: true });
  // 30 satır; ilk testte çalışılan kelimeler kilitli (işaret düğmesi yok).
  await expect(page.locator("main ul.divide-y > li")).toHaveCount(30);
  await expect(knowButtons.first()).toBeVisible();
  // İlk testte "Çok kolay" denen kelime zaten işaretli: işaretsiz bir kelime seç.
  await press(page.getByRole("button", { name: "Biliyorum", exact: true, pressed: false }).filter({ visible: true }).first());
  await expect(vis(page, "placement-save-state")).toHaveText("Kaydedildi", { timeout: 60_000 });
  await expectNoOverflow(page, "/german/placement");
  await press(page.getByRole("button", { name: "Sonraki sayfa" }).filter({ visible: true }));
  await expect(page.getByText("Sayfa 2/10")).toBeVisible({ timeout: 60_000 });
  await page.goto("/german");
  await expect(vis(page, "de-link-placement")).toContainText("Sayfa 2/10'den devam et", { timeout: 60_000 });
  await expect(vis(page, "de-link-grammar")).toContainText(`1/${lessons.length} ders`);

  // Kaynaklar: yalnızca doğrulanmış bağlantılar, yeni sekmede.
  await press(vis(page, "de-link-resources"));
  const res = vis(page, "de-resources");
  await expect(res).toBeVisible({ timeout: 60_000 });
  await expect(res.getByRole("link")).toHaveCount(3);
  await expect(res.getByRole("link", { name: "DW Nicos Weg" })).toHaveAttribute("target", "_blank");
  await expectNoOverflow(page, "/german/resources");
});
