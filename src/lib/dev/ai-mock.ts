import "server-only";
import { cookies } from "next/headers";
import { AI_MOCK_COOKIE, type AiMockMode, resolveAiMockMode } from "./dev-tools";

/** Bu isteğin sahte yapay zekâ modu (production'da her zaman null). */
export async function getAiMockMode(): Promise<AiMockMode> {
  if (process.env.NODE_ENV === "production") return null;
  let cookie: string | undefined;
  try {
    cookie = (await cookies()).get(AI_MOCK_COOKIE)?.value;
  } catch {
    // İstek bağlamı yok (birim testi, betik): yalnızca ortam değişkeni geçerli.
    cookie = undefined;
  }
  return resolveAiMockMode(cookie);
}
