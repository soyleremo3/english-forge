import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Next.js 16'da middleware'in adı "proxy". Oturumu yeniler ve girişi zorunlu kılar.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Statik dosyalar, görseller ve PWA dosyaları (manifest, /icon/*, /apple-icon) hariç her şey.
    "/((?!_next/static|_next/image|favicon.ico|icon/|apple-icon|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
