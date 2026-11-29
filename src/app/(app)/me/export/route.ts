import { requireUser } from "@/lib/auth/current-user";
import { exportUserData } from "@/lib/data-export";
import { getStudyDate } from "@/lib/time";

// Ayarlar → "Verilerimi indir": kullanıcının bütün verisi tek JSON dosyası.
export async function GET() {
  const { supabase, userId, now } = await requireUser();
  const data = await exportUserData(supabase, userId, now);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="englishforge-${getStudyDate(now)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
