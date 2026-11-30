import "server-only";
import { cookies } from "next/headers";
import { OEMBED_MOCK_COOKIE, resolveOembedMock } from "./dev-tools";

/** Bu istekte sahte oEmbed modu (SPEC 8.2) açık mı (production'da her zaman false). */
export async function getOembedMock(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false;
  let cookie: string | undefined;
  try {
    cookie = (await cookies()).get(OEMBED_MOCK_COOKIE)?.value;
  } catch {
    cookie = undefined;
  }
  return resolveOembedMock(cookie);
}
