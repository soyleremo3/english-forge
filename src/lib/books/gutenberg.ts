import { z } from "zod";

// Project Gutenberg içe aktarma kuralları (SPEC 8.1). Saf; ağ işlemleri gutenberg-server.ts'de.
// Bilgiler Gutendex API'sinden (https://gutendex.com) alınır; Gutendex yanıt vermezse Gutenberg'in kendi
// RDF kaydından (ayna: gutenberg.pglaf.org). EPUB önce gutenberg.org'dan, olmazsa aynadan indirilir.

export const GUTENDEX_URL = "https://gutendex.com/books";
export const GUTENBERG_MIRROR = "https://gutenberg.pglaf.org";

export function rdfUrl(id: number): string {
  return `${GUTENBERG_MIRROR}/cache/epub/${id}/pg${id}.rdf`;
}

/** Resimsiz EPUB'ın aynadaki adresi. */
export function mirrorEpubUrl(id: number): string {
  return `${GUTENBERG_MIRROR}/cache/epub/${id}/pg${id}.epub`;
}

/** Türkiye'de telif: yazarın ölümünden sonraki yılbaşından itibaren 70 yıl. */
export const COPYRIGHT_YEARS = 70;

export function isPublicDomainInTurkey(deathYears: readonly (number | null)[], year: number): boolean {
  if (deathYears.length === 0) return false;
  return deathYears.every((d) => d !== null && d + COPYRIGHT_YEARS < year);
}

const personSchema = z.object({
  name: z.string(),
  death_year: z.number().int().nullable().optional(),
});

export const gutendexBookSchema = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  authors: z.array(personSchema),
  translators: z.array(personSchema).optional(),
  languages: z.array(z.string()),
  copyright: z.boolean().nullable(),
  formats: z.record(z.string(), z.string()),
});
export type GutendexBook = z.infer<typeof gutendexBookSchema>;

export type GutenbergInfo = {
  id: number;
  title: string;
  author: string | null;
  epubUrls: string[];
};

export type GutenbergCheck =
  | { ok: true; info: GutenbergInfo }
  | { ok: false; error: "not_found" | "copyright" | "language" | "no_epub" };

/** "Carroll, Lewis" → "Lewis Carroll". */
export function displayName(name: string): string {
  const parts = name.split(",").map((p) => p.trim());
  if (parts.length === 2 && parts[0] && parts[1] && !/\d/.test(parts[1])) return `${parts[1]} ${parts[0]}`;
  return name.trim();
}

/**
 * Gutendex kaydını denetler: İngilizce, ABD'de telifsiz, yazar ve çevirmenler Türkiye'de de telifsiz,
 * EPUB var. EPUB adresleri: önce resimsiz sürüm (daha küçük), sonra Gutendex'in verdiği.
 */
export function checkGutendexBook(raw: unknown, year: number): GutenbergCheck {
  const parsed = gutendexBookSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "not_found" };
  const b = parsed.data;
  if (!b.languages.includes("en")) return { ok: false, error: "language" };
  const people = [...b.authors, ...(b.translators ?? [])];
  if (b.copyright !== false || !isPublicDomainInTurkey(people.map((p) => p.death_year ?? null), year)) {
    return { ok: false, error: "copyright" };
  }
  const epub = Object.entries(b.formats).find(([type]) => type.startsWith("application/epub+zip"))?.[1];
  if (!epub) return { ok: false, error: "no_epub" };
  const noImages = `https://www.gutenberg.org/ebooks/${b.id}.epub.noimages`;
  return {
    ok: true,
    info: {
      id: b.id,
      title: b.title.slice(0, 300),
      author: b.authors[0] ? displayName(b.authors[0].name).slice(0, 200) : null,
      epubUrls: [...new Set([noImages, mirrorEpubUrl(b.id), epub])],
    },
  };
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function agents(xml: string, tag: string): { name: string; death_year: number | null }[] {
  const out: { name: string; death_year: number | null }[] = [];
  for (const m of xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))) {
    const block = m[1] ?? "";
    const name = block.match(/<pgterms:name>([\s\S]*?)<\/pgterms:name>/)?.[1];
    const death = block.match(/<pgterms:deathdate[^>]*>(-?\d+)<\/pgterms:deathdate>/)?.[1];
    if (name) out.push({ name: decodeXml(name), death_year: death ? Number(death) : null });
  }
  return out;
}

/**
 * Gutenberg RDF kaydını Gutendex biçimine çevirir (Gutendex yanıt vermediğinde).
 * copyright: "Public domain in the USA." değilse telifli sayılır.
 */
export function parseGutenbergRdf(xml: string, id: number): GutendexBook | null {
  const title = xml.match(/<dcterms:title>([\s\S]*?)<\/dcterms:title>/)?.[1];
  if (!title) return null;
  const rights = xml.match(/<dcterms:rights>([\s\S]*?)<\/dcterms:rights>/)?.[1] ?? "";
  const languages = [...xml.matchAll(/<dcterms:language>[\s\S]*?<rdf:value[^>]*>([^<]+)<\/rdf:value>/g)].map((m) =>
    (m[1] ?? "").trim(),
  );
  const hasEpub = /\.epub3?(\.images|\.noimages)?"|application\/epub\+zip/.test(xml);
  return {
    id,
    // MARC alt alan işaretleri ("Black Beauty : $b The autobiography…") temizlenir.
    title: decodeXml(title).replace(/\s*\$[a-z]\s*/g, " ").replace(/\s+:/g, ":"),
    authors: agents(xml, "dcterms:creator"),
    translators: agents(xml, "marcrel:trl"),
    languages,
    copyright: /public domain in the usa/i.test(rights) ? false : true,
    formats: hasEpub ? { "application/epub+zip": mirrorEpubUrl(id) } : {},
  };
}

export function parseGutenbergId(raw: string): number | null {
  const m = raw.trim().match(/^(?:https?:\/\/(?:www\.)?gutenberg\.org\/ebooks\/)?(\d{1,6})\/?$/);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

/** ZIP (EPUB) dosyası "PK\x03\x04" ile başlar. */
export function looksLikeEpub(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}
