import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { getStudyDate } from "@/lib/time";
import { parseBankQuery, toAnkiTsv, toCsv } from "@/lib/word-bank";
import { exportBankRows } from "@/lib/word-bank-server";

// Kelime bankası dışa aktarma (SPEC 5.8): ?format=csv | tsv (Anki), mevcut filtrelerle.
export async function GET(request: NextRequest) {
  const { supabase, now } = await requireUser();
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = params.format === "tsv" ? "tsv" : "csv";
  const rows = await exportBankRows(supabase, parseBankQuery(params), now);
  const date = getStudyDate(now);
  const body = format === "tsv" ? toAnkiTsv(rows) : toCsv(rows);
  return new Response(body, {
    headers: {
      "Content-Type": format === "tsv" ? "text/tab-separated-values; charset=utf-8" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="englishforge-words-${date}.${format === "tsv" ? "txt" : "csv"}"`,
      "Cache-Control": "no-store",
    },
  });
}
