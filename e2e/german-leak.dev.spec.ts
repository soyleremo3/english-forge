import { readFileSync } from "node:fs";
import { type Page, test } from "@playwright/test";
import { advanceOneDay, expect, login, press, resetClock } from "./support/helpers";

// Almanca → İngilizce sızıntı testi (docs/DE_SPEC.md 2): İngilizce sayılar Almanca veri eklenmeden önce kaydedilir,
// sonra arayüzden Almanca veri oluşturulur (grup çalışması → learning kartlar, "Çok kolay" → known, Almanca
// review_logs ve quiz_attempts). Aynı gün İngilizce sayılar birebir aynı kalmalı; ertesi gün Almanca kartlar da
// vadeli olduğunda İngilizce tekrar yalnızca İngilizce kartları göstermeli. Yapay zekâ kullanılmaz.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

type DeWord = { lemma: string; pos: string; genders?: string[] | null; plural_only?: boolean; tr_meanings: { text: string }[] };
const ARTICLE: Record<string, string> = { m: "der", f: "die", n: "das" };
const words = (JSON.parse(readFileSync("data/de/words.json", "utf8")) as { words: DeWord[] }).words;
const articleOf = (w: DeWord) => (w.pos !== "noun" ? "" : w.plural_only ? "die" : ARTICLE[w.genders?.[0] ?? ""] ?? "");
const display = (w: DeWord) => [articleOf(w), w.lemma].filter(Boolean).join(" ");
const byMeaning = new Map(words.map((w) => [w.tr_meanings.map((m) => m.text).join(", "), display(w)]));
const byDisplay = new Map(words.map((w) => [display(w), w.tr_meanings[0]?.text ?? ""]));

const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });

/** İngilizce tarafın sayıları: Bugün'deki İngilizce görev satırları, Kelimeler toplamı, Ben istatistikleri. */
async function englishSnapshot(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible({ timeout: 60_000 });
  const rows = (await page.locator("ol > li").allInnerTexts())
    .filter((t) => !t.includes("Almanca"))
    // Sıra numarası yerine yalnızca içerik (Almanca satırı numaraları kaydırmaz ama yine de sayılmaz).
    .map((t) => t.replace(/^\s*(\d+|✓)\s*/, "").trim());
  await page.goto("/words");
  const total = (await page.getByText(/^\d+ kelime$/).filter({ visible: true }).first().innerText()).trim();
  // Öğreniliyor ve "zaten biliyordum" listeleri satır satır (Almanca kelime eklenirse burada görünürdü).
  const listOf = async (status: string) => {
    await page.goto(`/words?status=${status}`);
    await expect(page.getByText(/^\d+ kelime$/).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
    return page.locator("main ul > li").allInnerTexts();
  };
  const learning = await listOf("learning");
  const known = await listOf("known");
  await page.goto("/me");
  const learned = (await vis(page, "stat-words").innerText()).trim();
  const ngsl = (await page.locator("dl > div").filter({ hasText: "NGSL ilerlemesi" }).innerText()).trim();
  return { rows, total, learning, known, learned, ngsl };
}

/** Tekrar ekranındaki kartın ya da yazılı sorunun ilk satırı (gösterilen kelime / anlam). */
async function firstLine(page: Page): Promise<string> {
  const card = page.getByRole("button", { name: /Kartı çevir/ }).first();
  const el = (await card.isVisible()) ? card : page.locator("main form").locator("xpath=..");
  return ((await el.innerText()).split("\n").map((x) => x.trim()).find(Boolean) ?? "").trim();
}

async function answer(page: Page, text: string) {
  await vis(page, "de-answer").fill(text);
  await press(page.getByRole("button", { name: "Kontrol et" }).filter({ visible: true }));
  await expect(vis(page, "de-feedback")).toBeVisible();
}

test("Almanca veri İngilizce sayılara ve akışlara sızmaz", async ({ page }) => {
  test.setTimeout(900_000);
  await login(page);
  try {
    const before = await englishSnapshot(page);

    // Almanca veri: bir grup (biri "Çok kolay"), grup sınavı (hepsi doğru).
    await page.goto("/german/learn");
    const card = vis(page, "de-card");
    await expect(card).toBeVisible({ timeout: 60_000 });
    const first = await card.locator("p.text-3xl").innerText();
    await press(page.getByRole("button", { name: "Çok kolay, bir daha sorma" }));
    await expect(card.locator("p.text-3xl")).not.toHaveText(first);
    const learned: string[] = [];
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
      const reply = toGerman ? (byMeaning.get(text) ?? "x") : (byDisplay.get(text) ?? "x");
      if (!toGerman) learned.push(text);
      await answer(page, reply);
      await press(page.getByRole("button", { name: /^(Sonraki|Sonuçları gör)$/ }).filter({ visible: true }));
    }
    await expect(vis(page, "de-quiz-result")).toContainText("Kaydedildi");
    expect(learned.length).toBe(5);

    // Aynı gün: İngilizce sayılar birebir aynı.
    const after = await englishSnapshot(page);
    expect(after).toEqual(before);

    // DE listesi Almanca kelimeleri gösterir (EN listeleri yukarıda değişmedi).
    await page.goto("/words?lang=de");
    await expect(vis(page, "words-de-list")).toBeVisible({ timeout: 60_000 });

    // Ertesi gün: Almanca kartlar da vadeli. İngilizce Tekrar yalnızca İngilizce 8 kartı sayar ve gösterir.
    await advanceOneDay(page);
    await expect(page.getByRole("link", { name: /Tekrar/ }).first()).toContainText("0/8");
    await page.goto("/study/review");
    await expect(page.getByText("1/8")).toBeVisible({ timeout: 60_000 });
    for (let i = 0; i < 8; i++) {
      const input = page.locator("#quiz-answer");
      const card = page.getByRole("button", { name: /Kartı çevir/ }).first();
      await expect(input.or(card).first()).toBeVisible();
      // Kartın ön yüzündeki kelime (ilk satır) Almanca kelimelerden biri olmamalı.
      const front = await firstLine(page);
      expect(learned, `İngilizce tekrarda Almanca kelime: ${front}`).not.toContain(front);
      if (await input.isVisible()) {
        await input.fill("zz");
        await input.press("Enter");
        await press(page.getByRole("button", { name: /Sonraki|Sonuçları gör/ }));
      } else {
        await page.keyboard.press(" ");
        await page.keyboard.press("2");
      }
    }

    // Almanca tekrar ise yalnızca bugün öğrenilen Almanca kartları gösterir.
    await page.goto("/german/review");
    await expect(page.getByText(`0/${learned.length}`, { exact: true })).toBeVisible({ timeout: 60_000 });
  } finally {
    await resetClock(page);
  }
});
