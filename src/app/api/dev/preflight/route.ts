import { getAiMockMode } from "@/lib/dev/ai-mock";
import { isDevToolsEnabled } from "@/lib/dev/dev-tools";
import { getGutenbergMock } from "@/lib/dev/gutenberg-mock";
import { getOembedMock } from "@/lib/dev/oembed-mock";

// E2E ön kontrolü (scripts/e2e-dev.ts, e2e/global-setup.ts): testler başlamadan önce sunucunun `next dev`
// olduğunu, sahte yapay zekâ modunun (ef-ai-mock çerezi) ve sahte Gutenberg (ef-gutenberg-mock) ve oEmbed (ef-oembed-mock) modlarının
// gerçekten etkin olduğunu doğrular.
// Production'da 404. Gizli bilgi döndürmez; giriş gerektirmez (src/lib/supabase/proxy.ts).
export async function GET(): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (!isDevToolsEnabled()) return new Response(null, { status: 404, headers });
  return Response.json({ dev: true, aiMock: await getAiMockMode(), gutenbergMock: await getGutenbergMock(), oembedMock: await getOembedMock() }, { headers });
}
