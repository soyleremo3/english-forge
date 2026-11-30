import "server-only";
import { cookies } from "next/headers";
import { GUTENBERG_MOCK_COOKIE, resolveGutenbergMock } from "./dev-tools";

/** Bu istekte sahte Gutenberg modu açık mı (production'da her zaman false). */
export async function getGutenbergMock(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false;
  let cookie: string | undefined;
  try {
    cookie = (await cookies()).get(GUTENBERG_MOCK_COOKIE)?.value;
  } catch {
    cookie = undefined;
  }
  return resolveGutenbergMock(cookie);
}
