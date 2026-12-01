// Ses biçimleri (SPEC 9.2). Tarayıcı (MediaRecorder) ve sunucu (Gemini'ye gönderim) aynı kuralları kullanır. Saf.
//
// Gemini'nin kabul ettiği türler (ai.google.dev/gemini-api/docs/audio): wav, mp3, aiff, aac, ogg, flac, mpeg, m4a,
// opus, webm… `audio/mp4` listede yok; iPhone Safari'nin ürettiği MP4/AAC kaydı aynı kapsayıcı olduğu için
// `audio/m4a` olarak gönderilir. Dönüştürme yapılmaz.

/** MediaRecorder için tercih sırası: Chrome webm/opus, Safari mp4/aac. */
export const RECORDER_MIME_PREFERENCE = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/aac",
] as const;

/** Hedef bit hızı: 9 dakikalık 4/3/2 kaydı bile ~2,2 MB (SPEC 9.3). */
export const RECORDER_BITS_PER_SECOND = 32_000;

/** Bir istekte gönderilebilecek toplam ses boyutu (Vercel fonksiyon gövdesi 4,5 MB; SPEC 9.2). */
export const MAX_AUDIO_REQUEST_BYTES = 4 * 1024 * 1024;

/** Desteklenen ilk türü seçer; hiçbiri yoksa "" (tarayıcı kendi varsayılanını kullanır). */
export function pickRecorderMime(isTypeSupported: (type: string) => boolean): string {
  for (const type of RECORDER_MIME_PREFERENCE) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      // Bazı tarayıcılar bilinmeyen türde hata fırlatır.
    }
  }
  return "";
}

const DIRECT = new Set(["audio/webm", "audio/aac", "audio/ogg", "audio/wav", "audio/mpeg", "audio/mp3", "audio/flac"]);

/**
 * Kaydın türünü Gemini'nin kabul ettiği türe eşler; desteklenmeyen türde null.
 * "audio/webm;codecs=opus" → "audio/webm", "audio/mp4" → "audio/m4a", "audio/x-wav" → "audio/wav".
 */
export function geminiAudioMime(blobType: string): string | null {
  const base = blobType.split(";")[0]!.trim().toLowerCase();
  if (base === "video/webm") return "audio/webm"; // bazı Chrome sürümleri ses kaydını video/webm diye etiketler
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "audio/m4a" || base === "video/mp4") return "audio/m4a";
  if (base === "audio/x-wav" || base === "audio/wave") return "audio/wav";
  return DIRECT.has(base) ? base : null;
}

/** Dosya adı uzantısı (indirme ve hata ayıklama için). */
export function audioExtension(mime: string): string {
  const m = geminiAudioMime(mime);
  if (m === "audio/webm") return "webm";
  if (m === "audio/m4a") return "m4a";
  if (m === "audio/aac") return "aac";
  if (m === "audio/ogg") return "ogg";
  if (m === "audio/wav") return "wav";
  return "bin";
}
