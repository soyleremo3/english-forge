// Kitap dosyalarının tarayıcıdaki kopyası (IndexedDB, SPEC 8.1):
// - "Sadece bu cihazda sakla" kitaplarının tek kopyası,
// - Storage'dan indirilen dosyaların önbelleği (aylık 5 GB veri çıkışı): kitap dosyası değişmedikçe
//   (kitap id + boyut) yeniden indirilmez.
// Yalnızca tarayıcıda çalışır; ek paket kullanmaz. Dosya Blob değil ArrayBuffer olarak saklanır: Safari özel
// sekmede (ve WebKit test öykünmesinde) IndexedDB'ye Blob yazamaz.

import { cacheKey } from "@/lib/books/books";

const DB_NAME = "ef-books";
const STORE = "files";
const VERSION = 1;

type StoredFile = { key: string; bookId: string; data: ArrayBuffer; type: string; savedAt: number };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB yok"));
      return;
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "key" });
        store.createIndex("bookId", "bookId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB açılamadı"));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      let result: T | undefined;
      if (req) req.onsuccess = () => (result = req.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB hatası"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB işlemi iptal edildi"));
    });
  } finally {
    db.close();
  }
}

/** Dosyayı kaydeder; aynı kitabın eski (farklı boyutlu) kopyaları silinir. */
export async function saveLocalFile(bookId: string, sizeBytes: number, blob: Blob): Promise<void> {
  const data = await blob.arrayBuffer();
  await deleteLocalFiles(bookId);
  await withStore("readwrite", (s) =>
    s.put({ key: cacheKey(bookId, sizeBytes), bookId, data, type: blob.type, savedAt: Date.now() } satisfies StoredFile),
  );
}

export async function getLocalFile(bookId: string, sizeBytes: number): Promise<Blob | null> {
  try {
    const row = await withStore<StoredFile | undefined>("readonly", (s) => s.get(cacheKey(bookId, sizeBytes)));
    return row ? new Blob([row.data], { type: row.type }) : null;
  } catch {
    return null;
  }
}

/** Bu kitabın bu cihazdaki bütün kopyalarını siler. */
export async function deleteLocalFiles(bookId: string): Promise<void> {
  try {
    const keys = await withStore<IDBValidKey[]>("readonly", (s) => s.index("bookId").getAllKeys(bookId));
    if (!keys || keys.length === 0) return;
    await withStore("readwrite", (s) => {
      for (const k of keys) s.delete(k);
    });
  } catch {
    // IndexedDB yoksa silinecek bir şey de yoktur.
  }
}

/** Bu cihazda dosyası olan kitap id'leri. */
export async function localBookIds(): Promise<Set<string>> {
  try {
    const rows = await withStore<StoredFile[]>("readonly", (s) => s.getAll());
    return new Set((rows ?? []).map((r) => r.bookId));
  } catch {
    return new Set();
  }
}
