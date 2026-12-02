import { readFileSync } from "node:fs";
import { type Page, test } from "@playwright/test";
import { expect, login, press } from "./support/helpers";

// Seviye tespiti, cümleler, kelime bankası ve veri indirme (SPEC 5.2, 5.7, 5.8).
// Yalnızca `npm run test:e2e:dev` ile çalışır: betik otomasyon hesabını hazırlar (bugünün ilk grubu 2 yanlışla
// bitmiş, seviye tespiti yapılmamış) ve bitince veriyi temizler.

const MANUAL = "zorptastic";

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır");

async function downloadText(page: Page, click: () => Promise<void>): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([page.waitForEvent("download"), click()]);
  const file = await download.path();
  return { name: download.suggestedFilename(), text: readFileSync(file, "utf8") };
}

test("seviye tespiti, cümleler, kelime bankası ve veri indirme", async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);

  // --- Seviye tespiti (SPEC 5.2): davet → 1. sayfa hepsi biliyorum (otomatik kayıt) → 2. sayfa ---
  const invite = page.getByRole("heading", { name: "Önce bildiğin kelimeleri işaretle" });
  await expect(invite).toBeVisible();
  await expect(page.getByRole("button", { name: "Şimdilik geç" })).toHaveCount(0);
  await press(page.getByRole("link", { name: "Başla" }));
  await expect(page.getByRole("heading", { name: "Seviye tespiti" })).toBeVisible();
  await expect(page.getByText(/^Sayfa 1\/\d+$/)).toBeVisible();
  const pages = Number((await page.getByText(/^Sayfa 1\/\d+$/).textContent())?.split("/")[1]);
  // Bugünün kelimeleri ilk sayfada ve kilitli (çakışma kuralı: çalışılan kelime değişmez).
  await expect(page.getByText("Çalışılıyor").first()).toBeVisible();
  await expect(page.getByText("Bu sayfada 0 biliyorum")).toBeVisible();
  await press(page.getByRole("button", { name: "Hepsini biliyorum" }).first());
  await expect(page.getByTestId("placement-save-state")).toHaveText("Kaydedildi");
  // Kaydet düğmesine basmadan yenile: işaretler duruyor.
  await page.reload();
  await expect(page.getByText(/^Sayfa 1\//)).toBeVisible();
  await expect(page.getByText("Bu sayfada 0 biliyorum")).toHaveCount(0);
  await press(page.getByRole("button", { name: "Sonraki sayfa" }));
  await expect(page.getByText(/^Sayfa 2\/\d+$/)).toBeVisible();

  // Sayfanın ortasında bir işaret, hemen "Bugün'e dön": onay sorulmadan kaydedilir.
  const firstRow = page.getByRole("group").first();
  await press(firstRow.getByRole("button", { name: "Biliyorum" }));
  await press(page.getByRole("link", { name: "Bugün'e dön" }));
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible();
  await expect(invite).toHaveCount(0);
  const resume = page.getByTestId("placement-continue");
  await expect(resume).toContainText(`Seviye tespitine devam et (1/${pages})`);
  await press(resume);
  await expect(page.getByText(new RegExp(`^Sayfa 2/${pages}$`))).toBeVisible();
  await expect(page.getByText("Bu sayfada 1 biliyorum")).toBeVisible();

  // "Şimdilik bitir" testi bitirmez: kart durur, Kelimeler ve Ben'de kalıcı giriş.
  await press(page.getByRole("button", { name: "Sonraki sayfa" }));
  await expect(page.getByText(new RegExp(`^Sayfa 3/${pages}$`))).toBeVisible();
  await press(page.getByRole("button", { name: "Şimdilik bitir" }));
  await expect(resume).toContainText(`(2/${pages})`);
  await page.goto("/words");
  await expect(page.getByTestId("placement-entry")).toContainText(`Seviye tespiti (2/${pages})`);
  await page.goto("/me");
  await press(page.getByTestId("placement-entry"));
  await expect(page.getByText(new RegExp(`^Sayfa 3/${pages}$`))).toBeVisible();

  // Son sayfada "Bitir": kart kaybolur, giriş "Yeniden yap" olur; işaretler kalır.
  await page.goto(`/placement?page=${pages}`);
  await press(page.getByRole("button", { name: "Bitir", exact: true }));
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible();
  await expect(resume).toHaveCount(0);
  await expect(invite).toHaveCount(0);
  await page.goto("/words");
  await expect(page.getByTestId("placement-entry")).toContainText("Seviye tespiti tamamlandı");
  await press(page.getByTestId("placement-entry"));
  await expect(page.getByText(/^Sayfa 1\//)).toBeVisible();
  await expect(page.getByText("Bu sayfada 0 biliyorum")).toHaveCount(0);

  // --- Cümleler: sınavda yanlış yapılanlar önce, 3 cümle → görev tamam, 4. cümle ek XP ---
  await page.goto("/sentences");
  await expect(page.getByText("Bugün 0/3 cümle")).toBeVisible();
  await expect(page.getByText(/Yapay zekâ kapalı. Yanındaki örnek cümleyle/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Cümlelerimi kontrol et/ })).toHaveCount(0);
  await expect(page.getByText("sınavda zorlandın").first()).toBeVisible();
  const boxes = page.locator("form").filter({ has: page.locator("textarea") });
  await expect(boxes).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const form = boxes.nth(i);
    await form.locator("textarea").fill(`This is my test sentence number ${i + 1}.`);
    await press(form.getByRole("button", { name: "Kaydet" }));
    await expect(page.getByText(`Bugün ${i + 1}/3 cümle`)).toBeVisible();
  }
  await expect(page.getByText("Görev tamamlandı")).toBeVisible();
  await boxes.nth(0).locator("textarea").fill("One more sentence for extra XP.");
  await press(boxes.nth(0).getByRole("button", { name: "Kaydet" }));
  await expect(page.getByText("Bugün 4/3 cümle")).toBeVisible();
  await expect(page.getByText("+15 XP", { exact: true })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Cümleler/ })).toContainText("Tamamlandı");

  // --- Kelime bankası: elle ekle, ara, filtrele, düzenle ---
  await page.goto("/words/new");
  await page.getByLabel("İngilizce kelime").fill(MANUAL);
  await page.getByLabel("Türkçe anlamlar").fill("deneme kelimesi");
  // Enter ile gönder (gerçek kullanımda da böyle). Düğme uzun formun en altında, sabit alt menünün üstünde:
  // Windows'ta ekran ölçeği %100 değilken WebKit öykünmesi tıklamayı yanlış koordinata gönderiyor (trace:
  // "click action done" ama submit yok). Düğmenin etkin olması (hidrasyon bitti) önce beklenir.
  await expect(page.getByRole("button", { name: "Kelimeyi ekle" })).toBeEnabled({ timeout: 60_000 });
  await page.getByLabel("Türkçe anlamlar").press("Enter");
  await expect(page).toHaveURL(/\/words\/\d+/);
  await expect(page.getByRole("heading", { name: MANUAL })).toBeVisible();
  const detailUrl = page.url().replace(/\?.*$/, "");

  // Aynı kelime ikinci kez eklenmez.
  await page.goto("/words/new");
  await page.getByLabel("İngilizce kelime").fill(MANUAL);
  await page.getByLabel("Türkçe anlamlar").fill("deneme");
  // Enter ile gönder (gerçek kullanımda da böyle). Düğme uzun formun en altında, sabit alt menünün üstünde:
  // Windows'ta ekran ölçeği %100 değilken WebKit öykünmesi tıklamayı yanlış koordinata gönderiyor (trace:
  // "click action done" ama submit yok). Düğmenin etkin olması (hidrasyon bitti) önce beklenir.
  await expect(page.getByRole("button", { name: "Kelimeyi ekle" })).toBeEnabled({ timeout: 60_000 });
  await page.getByLabel("Türkçe anlamlar").press("Enter");
  await expect(page.getByText("Bu kelime zaten bankada.")).toBeVisible();

  // Türkçe ve İngilizce arama, kaynak filtresi.
  await page.goto("/words");
  await page.getByRole("searchbox").fill("deneme kelim");
  await press(page.getByRole("button", { name: "Ara", exact: true }));
  await expect(page.getByRole("link", { name: new RegExp(MANUAL) })).toBeVisible();
  await page.goto(`/words?q=ZORPT&source=manual`);
  await expect(page.getByText("1 kelime")).toBeVisible();
  await page.goto("/words?status=known");
  await expect(page.getByText(/^\d+ kelime$/)).not.toHaveText("0 kelime");

  // Detay: anlam, alternatif, askıya al / çıkar.
  await page.goto(detailUrl);
  await page.getByLabel("Türkçe anlamlar").fill("deneme, sınama");
  await press(page.getByRole("button", { name: "Anlamları kaydet" }));
  await expect(page.getByText("Anlamlar kaydedildi.")).toBeVisible();
  await page.getByLabel("Kabul edilen İngilizce alternatifler").fill("zorp");
  await press(page.getByRole("button", { name: "Ekle", exact: true }));
  await expect(page.getByText("Alternatif eklendi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "zorp alternatifini sil" })).toBeVisible();
  await press(page.getByRole("button", { name: "Askıya al" }));
  await expect(page.locator("main header").getByText("Askıda", { exact: true })).toBeVisible();
  await press(page.getByRole("button", { name: "Askıdan çıkar" }));
  await expect(page.getByText("Kelime askıdan çıkarıldı.")).toBeVisible();
  await expect(page.getByLabel("Türkçe anlamlar")).toHaveValue("deneme, sınama");

  // Öğrenilen bir kelimenin detayı: sonraki tekrar, hatırlama olasılığı, geçmiş.
  await page.goto("/words?status=learning");
  await press(page.locator('main li a[href^="/words/"]').first());
  await expect(page.getByText("Hatırlama olasılığı")).toBeVisible();
  await expect(page.getByText(/^%\d+$/)).toBeVisible();
  await expect(page.getByText("Grup sınavı").first()).toBeVisible();

  // Bilinen bir kelimeyi sıfırla.
  await page.goto("/words?status=known");
  await press(page.locator('main li a[href^="/words/"]').first());
  await press(page.getByRole("button", { name: "Sıfırla" }));
  await press(page.getByRole("button", { name: "Evet, sıfırla" }));
  await expect(page.getByText("Kelime sıfırlandı.")).toBeVisible();
  await expect(page.locator("main header").getByText("Yeni", { exact: true })).toBeVisible();

  // --- Dışa aktarma: CSV, Anki TSV ---
  await page.goto("/words?source=manual");
  const csv = await downloadText(page, () => page.getByRole("link", { name: "CSV indir" }).click());
  expect(csv.name).toMatch(/\.csv$/);
  expect(csv.text).toContain("lemma,pos,tr_meanings");
  expect(csv.text).toContain(`${MANUAL},,deneme; sınama,new`);
  const tsv = await downloadText(page, () => page.getByRole("link", { name: "Anki TSV indir" }).click());
  expect(tsv.text.startsWith("#separator:tab")).toBe(true);
  expect(tsv.text).toContain(`${MANUAL}\tdeneme; sınama`);

  // --- Ayarlar → Verilerimi indir ---
  await page.goto("/me/settings");
  await expect(page.getByRole("link", { name: /Seviye tespitini aç/ })).toBeVisible();
  const json = await downloadText(page, () => press(page.getByRole("link", { name: /Verilerimi indir/ })));
  expect(json.name).toMatch(/^englishforge-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(json.text) as { app: string; tables: Record<string, Array<Record<string, unknown>>> };
  expect(data.app).toBe("EnglishForge");
  expect(data.tables.sentences.length).toBe(4);
  expect(data.tables.manual_words.map((w) => w.lemma)).toContain(MANUAL);
  expect(data.tables.user_words.some((w) => w.status === "known")).toBe(true);
  expect(data.tables.profiles[0]?.placement_completed_at).toBeTruthy();
});
