import { expect as baseExpect, type Locator, type Page, test } from "@playwright/test";

// Dev sunucusu sayfaları ilk açılışta derler; varsayılan 5 sn bazen yetmez.
const expect = baseExpect.configure({ timeout: 20_000 });

// Mobil kontrol (İstem 8): bütün ekranlar 360 px genişlikte yatay taşma olmadan çizilir; telefon klavyesi
// açıkken (görünür alan kısalınca) sınav sorusu ve cevap kutusu görünür kalır.
// Yalnızca `npm run test:e2e:dev` ile çalışır ("mobile" aşaması: bugünün grubu bitmiş, günlük test açık).
// Ekran görüntüleri: test-results/mobile-360/*.png

const email = process.env.E2E_EMAIL ?? "";
const password = process.env.E2E_PASSWORD ?? "";

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır");
test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });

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

async function expectNoHorizontalOverflow(page: Page, name: string, projectName: string) {
  await page.waitForLoadState("networkidle");
  const { scrollWidth, width, offenders } = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > width + 1 && getComputedStyle(el).position !== "fixed";
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)}`);
    return { scrollWidth: document.documentElement.scrollWidth, width, offenders };
  });
  await page.screenshot({ path: `test-results/mobile-360/${projectName}-${name}.png`, fullPage: true });
  expect(scrollWidth, `${name}: yatay taşma (${offenders.join(", ")})`).toBeLessThanOrEqual(width);
}

test("bütün ekranlar 360 px genişlikte taşmadan çizilir", async ({ page, browserName }, info) => {
  // Windows'ta ekran ölçeği %100 değilse WebKit öykünmesi genişliği yanlış ölçer (360 yerine 288);
  // genişlik kontrolü Chromium'da yapılır, gerçek iPhone görünümü docs/MANUAL_TESTS.md'de.
  test.skip(browserName === "webkit", "WebKit öykünmesi Windows'ta genişliği yanlış ölçer");
  test.setTimeout(300_000);
  await page.goto("/login");
  await expectNoHorizontalOverflow(page, "login", info.project.name);
  await login(page);

  const routes: Array<[string, string]> = [
    ["today", "/"],
    ["study", "/study"],
    ["study-new", "/study/new"],
    ["review", "/study/review"],
    ["daily-test", "/study/daily-test"],
    ["sentences", "/sentences"],
    ["words", "/words"],
    ["words-new", "/words/new"],
    ["placement", "/placement"],
    ["me", "/me"],
    ["settings", "/me/settings"],
    ["about", "/about"],
    ["library", "/library"],
  ];
  for (const [name, path] of routes) {
    await page.goto(path);
    await expect(page.locator("main h1, main h2").first()).toBeVisible();
    await expectNoHorizontalOverflow(page, name, info.project.name);
  }

  // Kelime detayı: bankadaki ilk kelime.
  await page.goto("/words");
  // Liste akışla (Suspense) gelir: ilk kelime bağlantısı görünene kadar bekle.
  let href: string | undefined;
  await expect
    .poll(async () => {
      const links = await page
        .locator('main a[href^="/words/"]')
        .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      href = links.find((h) => /^\/words\/\d+$/.test(h));
      return href;
    })
    .toBeTruthy();
  await page.goto(href!);
  await expect(page.locator("main h1").first()).toBeVisible();
  await expectNoHorizontalOverflow(page, "word-detail", info.project.name);
});

test("klavye açıkken sınav sorusu ve cevap kutusu görünür kalır", async ({ page }, info) => {
  test.setTimeout(180_000);
  await login(page);
  // Klavye açık taklidi: görünür yükseklik ~420 px (iPhone'da klavye ekranın yarısını kaplar).
  await page.setViewportSize({ width: 360, height: 420 });
  await page.goto("/study/daily-test");
  const input = page.locator("#quiz-answer");
  await expect(input).toBeVisible();
  await input.focus();
  // Yazı alanı odaklıyken alt menü gizlenir.
  await expect(page.locator("[data-app-nav]")).toBeHidden();
  await expect(input).toBeInViewport();
  // Soru (yön etiketi ve kelime) da görünür.
  await expect(page.getByText(/^(İngilizcesini|Türkçesini) yaz$/)).toBeInViewport();
  await expect(page.locator("section p.text-3xl").first()).toBeInViewport();
  await expect(page.getByRole("button", { name: /Kontrol et/ })).toBeInViewport();
  await page.screenshot({ path: `test-results/mobile-360/${info.project.name}-keyboard-quiz.png` });

  // Odak kalkınca menü geri gelir.
  await input.blur();
  await expect(page.locator("[data-app-nav]")).toBeVisible();

  // Cümleler: yazı alanı ve Kaydet düğmesi görünür kalır.
  await page.goto("/sentences");
  const area = page.locator("textarea").first();
  // Kullanıcı gibi: kutuyu görüp dokun (sayfa akışı tamamlanmadan programla odaklamak kutuyu ekran dışında bırakabiliyor).
  await page.waitForLoadState("networkidle");
  await area.scrollIntoViewIfNeeded();
  await area.click();
  await expect(area).toBeFocused();
  await expect(area).toBeInViewport();
  await page.screenshot({ path: `test-results/mobile-360/${info.project.name}-keyboard-sentences.png` });
});
