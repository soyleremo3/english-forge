import type { FullConfig } from "@playwright/test";
import { assertAiMockReady } from "./support/preflight";

// Geliştirici araçlı e2e (E2E_DEV=1) sahte yapay zekâ modu doğrulanmadan başlamaz (kota güvenliği).
// production.prod.spec.ts (E2E_PROD=1) yapay zekâ kullanmaz ve production'a karşı koştuğu için kontrol dışı.
export default async function globalSetup(config: FullConfig): Promise<void> {
  if (process.env.E2E_DEV !== "1" || process.env.E2E_PROD === "1") return;
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("E2E ön kontrol: baseURL yok.");
  await assertAiMockReady(baseURL);
}
