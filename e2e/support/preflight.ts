// Kota güvenliği: e2e testleri sahte yapay zekâ modu etkin değilse hiç başlamaz.
// Sunucu `next dev` olmalı ve ef-ai-mock=ok çereziyle istek atıldığında sahte mod "ok" dönmeli.
// Production sunucusunda /api/dev/preflight 404 döner → açık hata.

export const AI_MOCK_COOKIE = "ef-ai-mock";
export const GUTENBERG_MOCK_COOKIE = "ef-gutenberg-mock";
export const OEMBED_MOCK_COOKIE = "ef-oembed-mock";

export async function assertAiMockReady(baseUrl: string): Promise<void> {
  const url = new URL("/api/dev/preflight", baseUrl).toString();
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { cookie: `${AI_MOCK_COOKIE}=ok; ${GUTENBERG_MOCK_COOKIE}=1; ${OEMBED_MOCK_COOKIE}=1` },
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    throw new Error(`E2E ön kontrol: ${baseUrl} adresine ulaşılamadı. Önce "npm run dev" çalıştır.`);
  }
  const body: unknown = res.ok ? await res.json().catch(() => null) : null;
  const ok =
    typeof body === "object" &&
    body !== null &&
    (body as { dev?: unknown }).dev === true &&
    (body as { aiMock?: unknown }).aiMock === "ok" &&
    (body as { gutenbergMock?: unknown }).gutenbergMock === true &&
    (body as { oembedMock?: unknown }).oembedMock === true;
  if (!ok) {
    throw new Error(
      `E2E ön kontrol BAŞARISIZ (HTTP ${res.status}): ${baseUrl} sahte yapay zekâ / Gutenberg / oEmbed modunu desteklemiyor. ` +
        `Testler gerçek Gemini'yi çağırabilirdi, bu yüzden hiç başlatılmadı. Sunucu "npm run dev" ile açılmalı ` +
        `ve AI_MOCK ortam değişkeni boş ya da "ok" olmalı.`,
    );
  }
}
