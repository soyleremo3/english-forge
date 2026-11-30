import { expect, type Locator, type Page, test } from "@playwright/test";

// Production kontrolü (İstem 8): geliştirici araçları yok ve çalışmıyor, keepalive korumalı, PWA dosyaları yayında.
// Yayındaki adrese karşı çalışır:
//   E2E_PROD=1 E2E_BASE_URL=https://<vercel adresi> E2E_SPECS=e2e/login.spec.ts,e2e/production.prod.spec.ts npm run test:e2e:dev

const email = process.env.E2E_EMAIL ?? "";
const password = process.env.E2E_PASSWORD ?? "";

test.skip(process.env.E2E_PROD !== "1", "Yalnızca E2E_PROD=1 ile, yayındaki adrese karşı çalışır");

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
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible({ timeout: 30_000 });
}

test("keepalive CRON_SECRET olmadan 401 döner", async ({ request }) => {
  const res = await request.get("/api/cron/keepalive", { maxRedirects: 0 });
  expect(res.status()).toBe(401);
  const wrong = await request.get("/api/cron/keepalive", { headers: { authorization: "Bearer yanlis" }, maxRedirects: 0 });
  expect(wrong.status()).toBe(401);
});

test("PWA: manifest ve ikonlar giriş gerektirmeden açılır", async ({ request, page }) => {
  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  const json = (await manifest.json()) as { display: string; icons: Array<{ src: string }> };
  expect(json.display).toBe("standalone");
  for (const icon of json.icons) {
    const res = await request.get(icon.src, { maxRedirects: 0 });
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  const apple = await request.get("/apple-icon", { maxRedirects: 0 });
  expect(apple.status()).toBe(200);

  await page.goto("/login");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "EnglishForge");
});

test("geliştirici paneli görünmez, tarih kaydırma çerezi yok sayılır", async ({ page, context, baseURL }) => {
  test.skip(!email || !password, "Otomasyon hesabı şifresi yok");
  await login(page);

  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "Ben" })).toBeVisible();
  await expect(page.getByText("Geliştirici araçları")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tarihi 1 gün ileri al" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bugünü sıfırla" })).toHaveCount(0);

  // Elle konan tarih kaydırma çerezi production'da etkisiz: uyarı şeridi yok.
  await context.addCookies([{ name: "ef-dev-day-offset", value: "5", url: baseURL! }]);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Görevler" })).toBeVisible();
  await expect(page.getByText(/Geliştirici: tarih/)).toHaveCount(0);
});
