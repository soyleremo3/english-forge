/**
 * Almanca ham kaynakları indirir (docs/DE_SOURCES.md, DE_SPEC 13). Ağa çıkar; yalnızca gerektiğinde çalıştırılır.
 *
 *   npx tsx scripts/de-fetch.ts            # eksik dosyaları indirir, hash'leri yazar
 *   npx tsx scripts/de-fetch.ts --check    # indirmez; yereldeki dosyaların hash'ini kilit dosyasıyla karşılaştırır
 *
 * Dosyalar .cache/de/ klasörüne iner (gitignore, ~600 MB). URL, boyut, sha256 ve indirme tarihi
 * data/de/sources.lock.json dosyasına yazılır. Kilit dosyasında hash varsa yeni indirme onunla karşılaştırılır;
 * kaikki dump'ı değişmişse uyarı verilir (de:verify yeniden çalıştırılmalı).
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";

const ROOT = process.cwd();
const CACHE = path.join(ROOT, ".cache", "de");
const LOCK = path.join(ROOT, "data", "de", "sources.lock.json");

export const DE_RAW_SOURCES = [
  {
    source_id: "KAIKKI-EN-DE",
    // İngilizce Wiktionary'nin Almanca girdileri (dil başına işlenmiş dosya; ~99 MB sıkıştırılmış).
    file: "kaikki-en-german.jsonl.gz",
    url: "https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz",
  },
  {
    source_id: "KAIKKI-DE",
    // Almanca Wiktionary'nin Almanca (Deutsch) girdileri (dil başına işlenmiş dosya; ~314 MB sıkıştırılmış).
    file: "kaikki-de-deutsch.jsonl.gz",
    url: "https://kaikki.org/dewiktionary/Deutsch/kaikki.org-dictionary-Deutsch.jsonl.gz",
  },
  {
    source_id: "FREQ-OS2018",
    file: "de_50k.txt",
    url: "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/de/de_50k.txt",
  },
] as const;

type LockEntry = { source_id: string; url: string; file: string; bytes: number; sha256: string; downloaded_at: string; last_modified: string | null };
type LockFile = { note: string; sources: LockEntry[] };

function readLock(): LockFile | null {
  return existsSync(LOCK) ? (JSON.parse(readFileSync(LOCK, "utf8")) as LockFile) : null;
}

async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

async function download(url: string, dest: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "User-Agent": "EnglishForge-data-pipeline/1.0" } });
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
  const tmp = `${dest}.part`;
  await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream), createWriteStream(tmp));
  renameSync(tmp, dest);
  return res.headers.get("last-modified");
}

async function main() {
  const check = process.argv.includes("--check");
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(path.dirname(LOCK), { recursive: true });
  const old = readLock();
  const entries: LockEntry[] = [];
  let changed = false;

  for (const src of DE_RAW_SOURCES) {
    const dest = path.join(CACHE, src.file);
    const prev = old?.sources.find((s) => s.source_id === src.source_id);
    let lastModified = prev?.last_modified ?? null;
    if (!existsSync(dest)) {
      if (check) throw new Error(`${src.file} yok: önce npx tsx scripts/de-fetch.ts`);
      console.log(`İndiriliyor: ${src.source_id} …`);
      lastModified = await download(src.url, dest);
    }
    const digest = await sha256(dest);
    const bytes = statSync(dest).size;
    if (prev && prev.sha256 !== digest) {
      changed = true;
      console.warn(`UYARI: ${src.source_id} kilitli sürümden farklı (kaynak güncellenmiş olabilir). npm run de:verify yeniden çalıştırılmalı.`);
    }
    console.log(`${src.source_id}: ${(bytes / 1e6).toFixed(1)} MB, sha256 ${digest.slice(0, 16)}…`);
    entries.push({
      source_id: src.source_id,
      url: src.url,
      file: src.file,
      bytes,
      sha256: digest,
      downloaded_at: prev && prev.sha256 === digest ? prev.downloaded_at : new Date().toISOString().slice(0, 10),
      last_modified: lastModified,
    });
  }

  if (!check) {
    const lock: LockFile = {
      note: "Ham dosyalar .cache/de/ altında, repoya girmez. Yeniden indirmek için: npx tsx scripts/de-fetch.ts (docs/DE_SOURCES.md).",
      sources: entries,
    };
    writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
    console.log("Kilit: data/de/sources.lock.json");
  }
  if (check && changed) process.exit(1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
