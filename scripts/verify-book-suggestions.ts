/**
 * Öneri listesindeki kitapları Gutenberg'in RDF kayıtlarından doğrular (SPEC 8.1): başlık, yazar ölüm yılı,
 * dil, ABD'de telifsiz ve Türkiye'de 70 yıl kuralı. Ağa çıkar (kitap başına bir küçük istek); yalnızca liste
 * değiştiğinde elle çalıştırılır:  npx tsx scripts/verify-book-suggestions.ts
 */
import { checkGutendexBook, displayName, parseGutenbergRdf, rdfUrl } from "../src/lib/books/gutenberg";
import { BOOK_SUGGESTIONS } from "../src/lib/books/suggestions";

async function main() {
  const year = new Date().getUTCFullYear();
  let failed = 0;
  for (const s of BOOK_SUGGESTIONS) {
    try {
      const res = await fetch(rdfUrl(s.gutenbergId), { signal: AbortSignal.timeout(60_000) });
      const book = res.ok ? parseGutenbergRdf(await res.text(), s.gutenbergId) : null;
      const check = checkGutendexBook(book, year);
      const people = [...(book?.authors ?? []), ...(book?.translators ?? [])];
      const latest = Math.max(...people.map((p) => p.death_year ?? 9999));
      const ok = check.ok && latest === s.deathYear;
      if (!ok) failed++;
      console.log(
        `${ok ? "OK  " : "HATA"} ${s.gutenbergId} ${book?.title.slice(0, 50) ?? "?"} | ${people
          .map((p) => `${displayName(p.name)} (${p.death_year ?? "?"})`)
          .join(", ")} | listede ${s.deathYear}${check.ok ? "" : ` | ${check.error}`}`,
      );
    } catch (e) {
      failed++;
      console.log(`HATA ${s.gutenbergId} ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  process.exitCode = failed > 0 ? 1 : 0;
}

void main();
