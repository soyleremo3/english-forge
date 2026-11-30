import { type Page, test } from "@playwright/test";
import { aiMock, assertMockActive, expect, login, oembedMock, press } from "./support/helpers";

// Video ve konu kütüphanesi (SPEC 8.2). Gemini ve YouTube oEmbed HİÇ çağrılmaz: `ef-ai-mock=ok` sahte
// geri bildirim/sözlük/konu cevabı, `ef-oembed-mock=1` sahte başlık ("Sahte video <id>") verir.
// Oynatıcı iframe'i sayfada durur ama içeriği yüklenmeden de adresi ve öznitelikleri denetlenir.
// Hazırlık (scripts/e2e-dev.ts, "videos" aşaması): yapay zekâ açık, video kaydı yok.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const VIDEO_ID = "dQw4w9WgXcQ";
const SIX_MINUTE = "PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt";

async function expectPlayer(page: Page, path: RegExp) {
  const frame = page.getByTestId("video-player");
  await expect(frame).toBeAttached();
  const src = (await frame.getAttribute("src")) ?? "";
  const u = new URL(src);
  expect(u.origin, "oynatıcı yalnızca youtube-nocookie").toBe("https://www.youtube-nocookie.com");
  expect(u.pathname).toMatch(path);
  expect(u.searchParams.get("playsinline"), "iPhone için playsinline=1").toBe("1");
  expect(u.searchParams.get("rel")).toBe("0");
  await expect(frame).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
}

async function expectNoOverflow(page: Page, name: string) {
  // WebKit öykünmesi Windows'ta genişliği yanlış ölçer (e2e/mobile-360); genişlik Chromium'da denetlenir.
  if (!test.info().project.name.includes("chromium")) return;
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(300);
  const { scrollWidth, width } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${name}: 360 px'te yatay taşma`).toBeLessThanOrEqual(width);
}

test("videolar: filtre, konu önerisi, bağlantı ekleme, oynatıcı, Ne öğrendin, kelime, görev, katalog", async ({ page, context }) => {
  test.setTimeout(360_000);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);
  await oembedMock(context, page);

  // --- Kitaplık → Videolar sekmesi; alt menüde Kitaplık seçili ---
  await page.goto("/library");
  await press(page.getByRole("link", { name: "Videolar", exact: true }));
  await expect(page).toHaveURL(/\/videos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Videolar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kitaplık" }).first()).toHaveAttribute("aria-current", "page");

  // Sitenin genelinde no-referrer yok (YouTube "Error 153").
  const res = await page.request.get("/videos");
  expect(res.headers()["referrer-policy"] ?? "").not.toMatch(/no-referrer(?!-)/);

  // --- Seviye ve konu filtresi ---
  const catalog = page.getByTestId("video-catalog");
  await expect(catalog.locator("li")).not.toHaveCount(0);
  await press(page.getByTestId("level-filter").getByRole("link", { name: "C1", exact: true }));
  await expect(page).toHaveURL(/level=C1/);
  await expect(catalog).toContainText("Zero to Hero");
  await expect(catalog).not.toContainText("6 Minute English");
  await press(page.getByTestId("topic-filter").getByRole("link", { name: "Yapay zekâ", exact: true }));
  await expect(page).toHaveURL(/level=C1&topic=ai/);
  await expect(catalog.locator("li")).toHaveCount(1);
  await press(page.getByTestId("level-filter").getByRole("link", { name: "Hepsi" }));
  await expect(page).toHaveURL(/\/videos\?topic=ai$/);
  await press(page.getByTestId("topic-filter").getByRole("link", { name: "İngilizce", exact: true }));
  await expect(page).toHaveURL(/\/videos\?topic=english$/);
  await expect(catalog).toContainText("6 Minute English");

  // --- Konu önerileri: yalnızca YouTube arama bağlantıları; günde bir kez (yenilemede önbellekten) ---
  const topics = page.getByTestId("topic-suggestions");
  await press(topics.getByRole("button", { name: "Konu öner" }));
  const links = topics.getByTestId("topic-search-link");
  await expect(links).toHaveCount(3, { timeout: 60_000 });
  for (const href of await links.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href))) {
    const u = new URL(href);
    expect(u.origin + u.pathname).toBe("https://www.youtube.com/results");
    expect(u.searchParams.get("search_query")).toBeTruthy();
  }
  await page.reload();
  await expect(page.getByTestId("topic-search-link")).toHaveCount(3);
  await expect(page.getByTestId("topic-suggestions").getByRole("button", { name: "Konu öner" })).toHaveCount(0);

  await expectNoOverflow(page, "videos");
  await page.setViewportSize({ width: 1280, height: 800 });

  // --- Bağlantı ekleme: YouTube dışı reddedilir; youtu.be kabul, başlık oEmbed'den (sahte) ---
  await page.getByLabel("YouTube bağlantısı", { exact: true }).fill("https://vimeo.com/123456");
  await press(page.getByRole("button", { name: "Ekle", exact: true }));
  await expect(page.getByText("Yalnızca youtube.com ve youtu.be bağlantıları kabul edilir.")).toBeVisible();
  await page.getByLabel("YouTube bağlantısı", { exact: true }).fill(`https://youtu.be/${VIDEO_ID}`);
  await press(page.getByRole("button", { name: "Ekle", exact: true }));
  await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Sahte video ${VIDEO_ID}`);
  await expectPlayer(page, new RegExp(`^/embed/${VIDEO_ID}$`));

  // --- Ne öğrendin? → Dinleme görevi (+20 XP), sahte geri bildirim, hatalar hata defterine ---
  await page.getByLabel("Ne öğrendin? (İngilizce)").fill(
    "i learned how a elephant uses its trunk to drink water. It was very interesting and fun to watch today.",
  );
  await press(page.getByRole("button", { name: "Kaydet ve kontrol et" }));
  await expect(page.getByTestId("learned-status")).toHaveText("Dinleme görevi tamamlandı, +20 XP.", { timeout: 60_000 });
  const feedback = page.getByTestId("learned-feedback");
  await expect(feedback).toContainText("Sahte geri bildirim");
  await expect(feedback.locator("ins").first()).toBeVisible();

  // --- Videodan kelime ekleme: sözlük (sahte yapay zekâ) → "Desteme ekle" (source='video') ---
  await page.getByLabel("Kelime", { exact: true }).fill("nebula");
  await page.getByLabel("Geçtiği cümle (isteğe bağlı)").fill("The nebula glowed in the dark sky.");
  await press(page.getByRole("button", { name: "Anlamını bul" }));
  const sheet = page.getByTestId("word-sheet");
  await expect(sheet).toContainText("Yapay zekâdan", { timeout: 60_000 });
  await press(sheet.getByRole("button", { name: "Desteme ekle" }));
  await expect(sheet).toContainText("Destene eklendi.");
  await press(sheet.getByRole("button", { name: "Kapat" }));

  // Yenilemede son yazı ve geri bildirim görünür.
  await page.reload();
  await expect(page.getByTestId("learned-feedback")).toContainText("elephant");
  await expectNoOverflow(page, "video-watch");
  await page.setViewportSize({ width: 1280, height: 800 });

  // --- Hata defteri: source='video' ---
  await page.goto("/errors");
  await expect(page.getByText("an elephant", { exact: false }).first()).toBeVisible();
  await expect(page.getByText(/· video$/).first()).toBeVisible();

  // --- Kelime bankası: videodan eklenen kelime ---
  await page.goto("/words?source=video");
  await expect(page.getByText("nebula").first()).toBeVisible();

  // --- Bugün: Dinleme görevi tamamlandı (isteğe bağlı) ---
  await page.goto("/");
  const listening = page.getByRole("link", { name: /Dinleme/ });
  await expect(listening).toContainText("Tamamlandı");
  await expect(listening).toContainText("isteğe bağlı");

  // --- Katalog: 6 Minute English oynatma listesi nocookie ile açılır ---
  await page.goto("/videos?topic=english");
  const sixMinute = page.locator('[data-key="bbc-6-minute-english"]');
  await press(sixMinute.getByRole("button", { name: "İzle" }));
  await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await expectPlayer(page, /^\/embed\/videoseries$/);
  expect(new URL((await page.getByTestId("video-player").getAttribute("src")) ?? "").searchParams.get("list")).toBe(SIX_MINUTE);

  // --- Kendi videonu sil ---
  await page.goto("/videos");
  const mine = page.getByTestId("my-videos").locator("li").filter({ hasText: `Sahte video ${VIDEO_ID}` });
  await press(mine.getByRole("button", { name: "Sil" }));
  await expect(page.getByText("Henüz video yok.", { exact: false })).toBeVisible({ timeout: 30_000 });
});
