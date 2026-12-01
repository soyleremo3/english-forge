import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { loadLocalEnv } from "./scripts/load-env";

// Uçtan uca testler (SPEC 13). Yalnızca TEST kullanıcısıyla çalışır; gerçek hesaba dokunmaz.
//
//   npm run test:e2e
//
// Giriş bilgileri .env.local'dan okunur:
//   E2E_EMAIL     (boşsa ALLOWED_EMAILS içindeki "+test" adresi)
//   E2E_PASSWORD  (boşsa giriş gerektiren testler atlanır)
// Testler kendi production sunucusunu 3100 portunda açar; çalışan `npm run dev`i etkilemez.
// Telefondan erişimi taklit etmek için: E2E_HOST=<bilgisayar IP> (ör. 172.20.10.4) → testler o adrese gider.

loadLocalEnv();

const PORT = 3100;
const HOST = process.env.E2E_HOST || "localhost";
// Çalışan bir sunucuya bağlanmak için (ör. geliştirici araçlarını gerektiren testler, `npm run dev`):
//   E2E_BASE_URL=http://localhost:3000 E2E_DEV=1
const EXISTING = process.env.E2E_BASE_URL;

/** Chromium'un sahte mikrofonunun çaldığı kayıt (scripts/make-speech-fixtures.ps1). */
const FAKE_AUDIO = path.resolve("e2e", "fixtures", "speech.wav");

export default defineConfig({
  testDir: "./e2e",
  // Kota güvenliği: E2E_DEV=1 iken sahte yapay zekâ modu doğrulanmadan hiçbir test başlamaz.
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: EXISTING ?? `http://${HOST}:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "masaüstü-chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Speaking (SPEC 9.2): sahte mikrofon; izin penceresi çıkmaz, mikrofon e2e/fixtures/speech.wav'ı çalar.
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            `--use-file-for-fake-audio-capture=${FAKE_AUDIO}`,
          ],
        },
      },
    },
    { name: "iphone-safari", use: { ...devices["iPhone 14"] } },
  ],
  webServer: EXISTING
    ? undefined
    : {
        command: `npx next build && npx next start -p ${PORT}`,
        url: `http://${HOST}:${PORT}/login`,
        timeout: 300_000,
        reuseExistingServer: false,
      },
});
