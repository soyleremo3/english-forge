// Speaking ses kayıtlarının cihazdaki kopyası (IndexedDB, SPEC 9.2). Ses sunucuya kaydedilmez; son 10 deneme
// burada tutulur, daha eskisi silinir. Yalnızca tarayıcıda çalışır. Ses Blob değil ArrayBuffer olarak saklanır:
// Safari özel sekmede (ve WebKit test öykünmesinde) IndexedDB'ye Blob yazamaz.

const DB_NAME = "ef-speaking-audio";
const STORE = "attempts";
const VERSION = 1;

/** Cihazda tutulan en fazla deneme sayısı (SPEC 9.2). */
export const LOCAL_AUDIO_KEEP = 10;

type StoredClip = { data: ArrayBuffer; type: string };
type StoredAttempt = { attemptId: string; clips: StoredClip[]; savedAt: number };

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
        const store = db.createObjectStore(STORE, { keyPath: "attemptId" });
        store.createIndex("savedAt", "savedAt", { unique: false });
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

/** Saklanacak ve silinecek denemeler: en yeni `keep` tanesi kalır (saf, testli). */
export function attemptsToPrune(rows: readonly { attemptId: string; savedAt: number }[], keep = LOCAL_AUDIO_KEEP): string[] {
  return [...rows]
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(keep)
    .map((r) => r.attemptId);
}

/** Denemenin kayıtlarını saklar ve en eski denemeleri siler. Hata fırlatmaz (IndexedDB yoksa sessizce geçer). */
export async function saveAttemptAudio(attemptId: string, blobs: readonly Blob[]): Promise<boolean> {
  try {
    const clips = await Promise.all(blobs.map(async (b) => ({ data: await b.arrayBuffer(), type: b.type })));
    await withStore("readwrite", (s) => s.put({ attemptId, clips, savedAt: Date.now() } satisfies StoredAttempt));
    const rows = await withStore<StoredAttempt[]>("readonly", (s) => s.getAll());
    const prune = attemptsToPrune((rows ?? []).map((r) => ({ attemptId: r.attemptId, savedAt: r.savedAt })));
    if (prune.length > 0) {
      await withStore("readwrite", (s) => {
        for (const id of prune) s.delete(id);
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Denemenin bu cihazdaki kayıtları; yoksa null. */
export async function getAttemptAudio(attemptId: string): Promise<Blob[] | null> {
  try {
    const row = await withStore<StoredAttempt | undefined>("readonly", (s) => s.get(attemptId));
    return row ? row.clips.map((c) => new Blob([c.data], { type: c.type })) : null;
  } catch {
    return null;
  }
}
