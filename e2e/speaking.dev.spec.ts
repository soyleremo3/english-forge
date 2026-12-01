import { type BrowserContext, type Locator, type Page, test } from "@playwright/test";
import { aiMock, assertMockActive, expect, login, press } from "./support/helpers";

// IELTS Speaking Part 1/2/3, 4/3/2, Konuşma görevi, "İlk IELTS denemesi" rozeti (SPEC 9.2, 9.3, 4, 6).
// Gemini HİÇ çağrılmaz: `ef-ai-mock` çerezi sahte cevabı açar (kriterler 7 / 6,5 / 6 / 6 → görev bandı 6,375 değil
// 6,0; transkriptte "a apple" ve "i" → hata defterine iki hata).
// Mikrofon: Chromium'da sahte cihaz (playwright.config.ts: --use-fake-device-for-media-stream, e2e/fixtures/speech.wav).
// WebKit'te (iPhone öykünmesi) sahte cihaz bayrağı yok: getUserMedia ve MediaRecorder init script ile taklit edilir
// (iPhone Safari gibi audio/mp4 üretir). Uzun süreler (Part 2: 60 + 120 sn, 4/3/2: 9 dk) page.clock ile ileri sarılır.
// Hazırlık (scripts/e2e-dev.ts, "speaking" aşaması): yapay zekâ açık, bilgi notu onaylanmamış, deneme yok.

test.skip(process.env.E2E_DEV !== "1", "Yalnızca npm run test:e2e:dev ile çalışır (geliştirici araçları gerekir)");

const HYDRATION = { timeout: 180_000 };
async function pressAfterLoad(locator: Locator) {
  await expect(locator).toBeEnabled(HYDRATION);
  await press(locator);
}

/** Next önceki sayfaları gizli (Activity) tutabilir: aynı test kimliği iki kez bulunabilir; görünen seçilir. */
const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
const visText = (page: Page, text: string | RegExp, options?: { exact?: boolean }) =>
  page.getByText(text, options).filter({ visible: true });

const isWebKit = () => !test.info().project.name.includes("chromium");

/** WebKit: sahte mikrofon ve MediaRecorder (audio/mp4, iPhone Safari gibi). */
async function fakeMediaForWebKit(context: BrowserContext) {
  if (!isWebKit()) return;
  await context.addInitScript(() => {
    // Her adım ayrı: biri hata verirse (ör. salt okunur özellik) diğerleri yine kurulsun.
    let md = navigator.mediaDevices as MediaDevices | undefined;
    if (!md) {
      try {
        md = {} as MediaDevices;
        Object.defineProperty(navigator, "mediaDevices", { value: md, configurable: true });
      } catch {
        // yok say
      }
    }
    // Playwright'ın Windows WebKit derlemesinde MediaStream/Web Audio akışı yok; taklit kaydedici akışı kullanmaz.
    const fakeGetUserMedia = async () => ({ getTracks: () => [], getAudioTracks: () => [] }) as unknown as MediaStream;
    try {
      Object.defineProperty(md, "getUserMedia", { value: fakeGetUserMedia, configurable: true, writable: true });
    } catch {
      try {
        Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: fakeGetUserMedia, configurable: true, writable: true });
      } catch {
        // yok say
      }
    }
    class FakeRecorder {
      static isTypeSupported(t: string) {
        return t.startsWith("audio/mp4");
      }
      mimeType = "audio/mp4";
      state: "inactive" | "recording" = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        // Gerçek bir dosya değil; sahte yapay zekâ sesi dinlemez. Boyutu sıfırdan büyük olsun.
        const data = new Blob([new Uint8Array(2048).fill(7)], { type: "audio/mp4" });
        setTimeout(() => {
          this.ondataavailable?.({ data });
          this.onstop?.();
        }, 10);
      }
    }
    try {
      Object.defineProperty(window, "MediaRecorder", { value: FakeRecorder, configurable: true, writable: true });
    } catch {
      (window as unknown as { MediaRecorder: unknown }).MediaRecorder = FakeRecorder;
    }
  });
}

/** Tarayıcının konuşma tanıması yok (desteklemeyen tarayıcı durumu). */
async function noSpeechRecognition(context: BrowserContext) {
  await context.addInitScript(() => {
    for (const k of ["SpeechRecognition", "webkitSpeechRecognition"]) {
      try {
        Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true });
      } catch {
        // yok say
      }
    }
  });
}

async function expectStudyTab(page: Page) {
  await expect(page.locator("[data-app-nav]").getByRole("link", { name: "Çalış" })).toHaveAttribute("aria-current", "page");
}

async function expectNoOverflow(page: Page, name: string) {
  if (isWebKit()) return; // WebKit öykünmesi Windows'ta genişliği yanlış ölçer (e2e/mobile-360)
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

/** Kısa bir kayıt: başlat, biraz konuş, bitir; kayıt dinlenebilir olmalı. */
async function recordShort(page: Page) {
  await pressAfterLoad(page.getByRole("button", { name: "Kaydı başlat" }));
  await expect(vis(page, "recording")).toBeVisible();
  await page.waitForTimeout(1500);
  await press(page.getByRole("button", { name: "Kaydı bitir" }));
  await expect(vis(page, "clip-audio")).toHaveAttribute("src", /^blob:/);
}

async function recordQuestions(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await expect(visText(page, `Soru ${i + 1} / ${n}`)).toBeVisible();
    await recordShort(page);
    await press(page.getByRole("button", { name: i + 1 < n ? "Sonraki soru" : "Bitir" }));
  }
  await expect(vis(page, "speaking-review")).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("Speaking Part 1 → bilgi notu (ilk sefer), Part 2 otomatik durma (not yok), Part 3 aynı kart, görev + XP, rozet, hata defteri", async ({
  page,
  context,
}) => {
  test.setTimeout(1_500_000);
  await fakeMediaForWebKit(context);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  // --- Ayarlar: yapay zekâ bölümünde kısa bilgi notu ---
  await page.goto("/me/settings");
  await expect(vis(page, "speaking-ai-note")).toContainText("Google Gemini");

  // --- Part 1: dört soru, her soru ayrı kayıt ---
  await page.goto("/ielts/speaking");
  await expectStudyTab(page);
  await expectNoOverflow(page, "speaking-hub");
  await page.goto("/ielts/speaking/part1");
  await pressAfterLoad(page.getByRole("button", { name: "Başla (hazır konu)" }));
  await expect(vis(page, "speaking-prompt")).toContainText("Hazır konu");
  await expectNoOverflow(page, "speaking-part1");
  await recordQuestions(page, 4);
  await press(vis(page, "speaking-submit"));
  // İlk değerlendirmede bilgi notu çıkar.
  const notice = vis(page, "speaking-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Ses kaydın değerlendirme için Google Gemini'ye gönderilir");
  await press(notice.getByRole("button", { name: "Anladım, gönder" }));
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 120_000 });
  await expectStudyTab(page);
  const band = vis(page, "ielts-band");
  await expect(band).toContainText("6,0"); // 6,375 → 6,0 (aşağı yuvarlama)
  await expect(band).toContainText("Tahmini, resmi değildir");
  await expect(vis(page, "criterion-pronunciation")).toContainText("6,0");
  await expect(vis(page, "speaking-transcripts")).toContainText("Mock answer 4");
  await expect(vis(page, "device-audio").locator("audio")).toHaveCount(4);
  await expectNoOverflow(page, "speaking-result");

  // --- Part 2: hazırlık 1 dk (notlar), konuşma 2 dk; süre dolunca kayıt durur. Bilgi notu artık çıkmaz ---
  await page.clock.install();
  await page.goto("/ielts/speaking/part2");
  await pressAfterLoad(page.getByRole("button", { name: "Başla (hazır konu)" }));
  await expect(vis(page, "part2-prep")).toBeVisible();
  await vis(page, "part2-notes").fill("robots, park, friends");
  await page.clock.fastForward("01:02");
  await expect(vis(page, "part2-prep")).toBeHidden();
  await expect(vis(page, "part2-notes")).toHaveValue("robots, park, friends");
  // Klavye açıkken alt menü gizlenir (globals.css); odak kalkınca geri gelir ve öykünmede tıklama yerini kaydırır.
  await vis(page, "part2-notes").blur();
  await press(page.getByRole("button", { name: "Kaydı başlat" }));
  await expect(vis(page, "recording")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.clock.fastForward("02:01");
  await expect(vis(page, "auto-stopped")).toBeVisible();
  await expect(vis(page, "clip-audio")).toHaveAttribute("src", /^blob:/);
  await press(page.getByRole("button", { name: "Bitir" }));
  await press(vis(page, "speaking-submit"));
  await expect(vis(page, "speaking-notice")).toHaveCount(0);
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 120_000 });
  // Günün konuşması ≥ 2 dk: Konuşma görevi tamamlandı, +30 XP (günde bir kez).
  await expect(visText(page, "+30 XP (Konuşma görevi tamamlandı)")).toBeVisible();
  await expect(vis(page, "ielts-band")).toContainText("6,0");

  // --- Part 3: aynı kartla ---
  const cardTopic = (await page.locator('div[lang="en"] h2').first().textContent({ timeout: 30_000 }))?.trim() ?? "";
  expect(cardTopic).toMatch(/^Describe/);
  await press(page.getByRole("link", { name: "Aynı kartla Part 3'e geç" }));
  await expect(page).toHaveURL(/\/ielts\/speaking\/part3\?from=/);
  await pressAfterLoad(page.getByRole("button", { name: "Başla (hazır konu)" }));
  await expect(vis(page, "speaking-prompt")).toContainText(cardTopic);
  await recordQuestions(page, 4);
  await press(vis(page, "speaking-submit"));
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 120_000 });
  await expect(visText(page, "Kaydedildi.", { exact: true })).toBeVisible(); // XP günde bir kez
  await expect(vis(page, "ielts-band")).toContainText("6,0");

  // --- Bugün: Konuşma görevi tamamlandı ---
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Konuşma/ })).toContainText("Tamamlandı");

  // --- Hata defteri: konuşma kaynağı ---
  await page.goto("/errors");
  await expect(visText(page, "a apple").first()).toBeVisible();
  await expect(visText(page, "konuşma").first()).toBeVisible();

  // --- Rozet: İlk IELTS denemesi ---
  await page.goto("/me");
  await expect(page.locator('[data-badge="first_ielts"]')).toHaveAttribute("data-earned", "true");

  // --- IELTS geçmişi ve grafik: Speaking çizgisi ---
  await page.goto("/ielts");
  await expect(vis(page, "ielts-history")).toContainText("Speaking Part 3");
  // Üç band da 6,0: çizgi yatay (yüksekliği 0), görünür sayılmaz; DOM'da olması yeter.
  await expect(page.getByTestId("band-line-speaking").first()).toBeAttached();
});

test("4/3/2: üç tur, süreler dolunca durur, kelime/dk tablosu; yapay zekâ kapalı + konuşma tanıma yok; mikrofon izni reddi", async ({
  page,
  context,
}) => {
  test.setTimeout(1_200_000);
  await fakeMediaForWebKit(context);
  await login(page);
  await aiMock(context, page, "ok");
  await assertMockActive(page);

  // --- 4/3/2 (yapay zekâ açık, bilgi notu önceki testte onaylandı) ---
  await page.clock.install();
  await page.goto("/ielts/speaking/432");
  await pressAfterLoad(page.getByRole("button", { name: "Hazır konu" }));
  await expect(vis(page, "topic-432")).toContainText("Describe");
  await press(page.getByRole("button", { name: "Başla", exact: true }));
  for (const [i, mmss] of [
    [0, "04:01"],
    [1, "03:01"],
    [2, "02:01"],
  ] as const) {
    await expect(vis(page, "round-432")).toContainText(`${i + 1}. tur`);
    await press(page.getByRole("button", { name: "Kaydı başlat" }));
    await expect(vis(page, "recording")).toBeVisible();
    await page.waitForTimeout(1200);
    await page.clock.fastForward(mmss);
    await expect(vis(page, "round-432").locator("audio")).toHaveCount(1);
    await press(page.getByRole("button", { name: i < 2 ? "Sonraki tura geç" : "Bitir" }));
  }
  await press(vis(page, "speaking-submit"));
  await expect(page).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 120_000 });
  const table = vis(page, "table-432");
  await expect(table).toContainText("Kelime/dk");
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table).toContainText("240 sn");
  await expect(visText(page, "Sahte yorum")).toBeVisible();
  await expectNoOverflow(page, "432-result");

  // --- Yapay zekâ kapalı + tarayıcı konuşma tanımıyor: açıkça söylenir, kayıt yine kaydedilir ---
  await page.goto("/me/settings");
  const aiBox = page.getByLabel("Yapay zekâ özellikleri açık");
  await expect(aiBox).toBeEnabled(HYDRATION);
  await aiBox.uncheck();
  await press(page.getByRole("button", { name: "Kaydet" }));
  await expect(visText(page, "Ayarlar kaydedildi.")).toBeVisible();

  const page2 = await context.newPage();
  await noSpeechRecognition(context);
  await page2.goto("/ielts/speaking/part1");
  await expect(vis(page2, "browser-transcript-note")).toContainText("konuşma tanımayı desteklemiyor", HYDRATION);
  await pressAfterLoad(page2.getByRole("button", { name: "Başla (hazır konu)" }));
  await recordQuestions(page2, 4);
  await press(page2.getByRole("button", { name: "Kaydet" }));
  await expect(page2).toHaveURL(/\/ielts\/[0-9a-f-]{36}/, { timeout: 120_000 });
  await expect(vis(page2, "speaking-transcripts")).toContainText("Transkript çıkarılamadı");
  await expect(vis(page2, "ielts-band")).toHaveCount(0);
  await page2.close();

  // --- Mikrofon izni reddedilirse Türkçe açıklama ---
  const page3 = await context.newPage();
  await page3.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
      configurable: true,
      writable: true,
    });
  });
  await page3.goto("/ielts/speaking/part1");
  await pressAfterLoad(page3.getByRole("button", { name: "Başla (hazır konu)" }));
  await press(page3.getByRole("button", { name: "Kaydı başlat" }));
  await expect(vis(page3, "recorder-error")).toContainText("Mikrofon izni verilmedi");
  await page3.close();
});
