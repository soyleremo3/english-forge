# EnglishForge

Tek kullanıcılı İngilizce çalışma uygulaması: 8'lik gruplarla kelime kartları, yazılı sınavlar, FSRS aralıklı tekrar, cümle kurma, kelime bankası, seri ve motivasyon. Sonraki aşamalarda yapay zekâ geri bildirimi, okuyucu, video kütüphanesi ve IELTS hazırlığı.

**Kuralların tek kaynağı `docs/SPEC.md`.** Her işe başlamadan önce ilgili bölümü oku. Bir kural değişecekse önce SPEC güncellenir, sonra kod. SPEC'te olmayan bir karar gerekirse önce kullanıcıya sorulur, tahminle ilerlenmez.

## Ajanlar

Bu dosya bütün kodlama ajanları için çalışma kurallarının tek kaynağıdır (Claude Code doğrudan okur; Google Antigravity `AGENTS.md` üzerinden buraya bağlanır). Kurallar başka dosyaya kopyalanmaz; `GEMINI.md` ve `.agents/rules/` oluşturulmaz (Antigravity'de `AGENTS.md`'den öncelikli olup çakışma yaratır).

- **Aynı anda iki ajan (Claude Code ve Antigravity) bu repoda çalışmaz.** Biri bitirip commit + push yapmadan diğeri başlamaz; başlayan ajan önce `git status` ve `git pull` ile temiz ve güncel durumdan başlar.
- Ajana özel kalıcı hafızaya proje kuralı yazılmaz; yeni kalıcı kural/tercih bu dosyaya eklenir.
- Özet (ayrıntılar aşağıdaki bölümlerde):
  1. Önce `docs/SPEC.md`'nin ilgili bölümü okunur; SPEC'te olmayan karar için kullanıcıya sorulur.
  2. İş bitti denmeden önce `npm run lint`, `npm run typecheck`, `npm test` çalışır ve geçer; derlemeyi etkileyen değişikliklerde (yapılandırma, bağımlılık, rota, sunucu/istemci sınırı) `npm run build` de çalışır.
  3. Testler gerçek Gemini kotası harcamaz (sahte mod + preflight). Gerçek Gemini doğrulaması yalnızca `npm run ai:smoke`, en fazla 2 istek.
  4. Gizli anahtarlar asla ekrana yazdırılmaz, loglanmaz, commit edilmez.
  5. Her görevin sonunda sormadan commit + push; öncesinde `git status` ile `.env*` dosyalarının (yalnızca `.env.example` hariç) girmediği kontrol edilir.
  6. Elle denemeler en sonda; her görev otomatik testlerle doğrulanır, elle denenecekler `docs/MANUAL_TESTS.md`'ye yazılır.
  7. Rapor üç başlıkla biter: "Ne yaptım", "Nasıl denersin", "Senden istediklerim".

## Yığın

Next.js (App Router) · TypeScript strict · Tailwind CSS v4 · Supabase (`@supabase/ssr`) · Vercel AI SDK (`ai`, `@ai-sdk/google`) · zod · ts-fsrs · Zustand · Vitest + Testing Library · Playwright. Paket yöneticisi: npm.

## Komutlar

```bash
npm run dev        # geliştirme sunucusu (http://localhost:3000)
npm run dev:lan    # aynı ağdaki telefondan erişim için (http://<bilgisayar IP>:3000)
npm run build      # üretim derlemesi
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # vitest run (birim testleri)
npm run test:e2e   # Playwright (uçtan uca; masaüstü Chromium + iPhone Safari/WebKit; E2E_PASSWORD gerekir)
npm run users      # hesap oluştur / şifre belirle (şifre terminalde gizli girilir)
npm run test:e2e:dev   # geliştirici araçlı e2e, aşamalı (giriş, seviye tespiti, cümleler, kelime bankası, günlük test, ertesi gün tekrar, seri/dondurma/haftalık rapor); çalışan `npm run dev` gerekir. Telefon: E2E_PROJECT=iphone-safari, tek dosya: E2E_SPECS=e2e/x.dev.spec.ts
E2E_PROD=1 E2E_BASE_URL=https://<vercel adresi> E2E_SPECS=e2e/login.spec.ts,e2e/production.prod.spec.ts npm run test:e2e:dev   # yayındaki adrese karşı giriş + production kontrolü
npm run db:types   # Supabase tiplerini yeniden üret (supabase login gerekir)
npm run db:push    # migration'ları uzak veritabanına uygula (supabase db push --remote; supabase link gerekir)
npm run enrich -- --limit 50   # NGSL'yi Gemini ile zenginleştir → data/words.ngsl.json (kaldığı yerden devam eder)
npm run seed       # data/words.ngsl.json → words tablosu (service role, yalnızca yerel)
npm run words:report   # kalite özeti: işlev kelimeleri, alternatifler, kural uyarıları, --only komutu
npm run models     # Gemini model listesi
npm run ap:verify  # AP kart ve sorularını gerçek Java (Temurin 21) ile çalıştırıp doğrular → data/ap/csa/verification.json (içerik değişince)
npm run de:verify  # Almanca kelime/ders verisini ham Wiktionary verisiyle karşılaştırır → data/de/verification.json (içerik değişince; önce npx tsx scripts/de-fetch.ts)
npx tsx scripts/de-fetch.ts   # Almanca ham kaynakları .cache/de/ klasörüne indirir (~600 MB, ağa çıkar), sha256 → data/de/sources.lock.json
npx tsx scripts/de-build.ts   # ham veriden data/de/candidates.json (lemma, sıklık, dilbilgisi, Türkçe adaylar)
npx tsx scripts/de-assemble.ts   # candidates.json + authored.json (Claude yazımı anlam/örnek) → data/de/words.json; sonra npm run de:verify
npm run de:seed    # data/de/words.json → words tablosu (yalnızca lang='de'; doğrulanmamış kelime varsa durur; service role, yalnızca yerel)
npx tsx --conditions=react-server scripts/backup-user.ts   # gerçek hesabın user_words/review_logs/study_days/profiles satırlarını salt-okunur .cache/backup/<tarih>/ altına yazar
npm run ai:smoke   # gerçek Gemini ile küçük elle doğrulama (en fazla 2 istek; yalnızca gerektiğinde). Yazma: npm run ai:smoke -- writing, okuyucu: -- reading, video: -- video, IELTS: -- ielts; tek istekli: -- speaking (webm + m4a ses), -- ielts-reading, -- ielts-listening
npx tsx scripts/verify-book-suggestions.ts   # kitap önerilerini Gutenberg RDF'lerinden doğrula (ağa çıkar; yalnızca liste değişince)
npx tsx scripts/verify-videos.ts             # data/videos.json kanal/oynatma listelerini YouTube'dan doğrula (ağa çıkar; yalnızca liste değişince)
python scripts/make-test-books.py            # e2e deneme kitaplarını (e2e/fixtures/test-book.epub, .pdf) yeniden üret
powershell -ExecutionPolicy Bypass -File scripts/make-speech-fixtures.ps1   # konuşma kayıtları (e2e/fixtures/speech.wav/.webm/.m4a; Windows sesi + ffmpeg)
```

Kelime içerik kuralları SPEC 5.1'de. Alternatif yazım kuralının istisnaları `data/alternative-exceptions.json` dosyasında (`kind: "exclude" | "allow"`); koda gömülmez.

Betikler `tsx --conditions=react-server` ile çalışır; böylece `server-only` içeren modüller (`src/lib/ai.ts`) betiklerde de kullanılabilir.

## Supabase

- Proje: `english-forge`, ref `nqjbtiuygrxyvlmfrklt`, bölge eu-central-1.
- Şema yalnızca `supabase/migrations/` içindeki SQL dosyalarıyla değişir. Yeni migration dosya adı uzak veritabanındaki sürümle aynı olmalı (`supabase_migrations.schema_migrations`).
- Migration'lar `npm run db:push` ile uygulanır (önce `supabase link` gerekir), tipler `npm run db:types` ile üretilir (`supabase login` gerekir). Supabase MCP gerekmez; her şey Supabase CLI ile yapılabilir. MCP varsa yalnızca okuma/inceleme için kullanılabilir, şema değişikliği yine migration dosyası + `db:push` ile yapılır. CLI giriş/bağlantı yoksa kullanıcıdan `supabase login` / `supabase link` istenir.
- Supabase CLI 3.x: hedef varsayılan olarak yerel veritabanıdır; uzak için `--remote` gerekir (`db:push` betiği bunu içerir). `db:push` varsayılan olarak `supabase login` hesabının geçici giriş rolüyle bağlanır; `SUPABASE_DB_PASSWORD` **isteğe bağlıdır** (`.env.local`'da yok). Değişken tanımlıysa CLI onu ortamdan ve `.env*` dosyalarından okur; reddedilirse (`28P01`) boş verilerek (`SUPABASE_DB_PASSWORD= npx supabase db push --remote --yes`) giriş hesabıyla bağlanılır. Şifre ekrana yazdırılmaz.
- Tipler: `src/lib/supabase/database.types.ts` (üretilmiş, elle düzenlenmez).
- Client'lar: `src/lib/supabase/client.ts` (tarayıcı), `server.ts` (sunucu), `proxy.ts` (oturum yenileme + giriş zorunluluğu, `src/proxy.ts` çağırır). Next.js 16'da middleware'in adı `proxy`.
- Giriş: e-posta + şifre (`src/app/login/actions.ts`). Kayıt yok, Supabase'de kayıt kapalı; hesaplar `npm run users` ile oluşturulur. Yedek: 6 haneli e-posta kodu (`EMAIL_CODE_LOGIN=true` + SMTP gerekir). `ALLOWED_EMAILS` kontrolü sunucuda: giriş action'ları ve proxy. Tek açık sayfa `/login`.
- Profil varsayılanları: `src/lib/settings.ts` (`DEFAULT_SETTINGS`).

## Klasör yapısı

```
docs/SPEC.md              ürün ve teknik şartname (tek kaynak)
docs/MANUAL_TESTS.md      kullanıcının elle deneyeceği adımlar (her görevde güncellenir)
src/app/(app)/            giriş gerektiren rotalar (menülü düzen), SPEC bölüm 12
src/app/login, auth/      giriş sayfası, callback ve çıkış
src/proxy.ts              oturum yenileme ve giriş zorunluluğu (PWA dosyaları ve /api/cron hariç)
src/app/manifest.ts, icon.tsx, apple-icon.tsx, icon.svg  PWA (ikon çizimi src/lib/pwa/icon-art.tsx)
src/app/api/cron/keepalive  Supabase duraklamasını önleyen günlük cron (CRON_SECRET, src/lib/cron-auth.ts; vercel.json)
src/app/(app)/about       lisans ve atıflar
src/hooks/use-keep-in-view.ts  telefon klavyesi açıkken soru + cevap kutusunu görünür tutar
src/components/           arayüz bileşenleri (nav/ = alt ve sol menü)
src/i18n/tr.ts            BÜTÜN arayüz metinleri
src/lib/                  iş mantığı (time.ts, ai.ts, fsrs, cevap kontrolü ...)
src/lib/study-days.ts     study_days okuma/yazma, Bugün durumu, görev güncelleme (server-only)
src/lib/today/tasks.ts    görev durumları, kilit, günün tamamlanma kuralı (saf, testli)
src/lib/gamification.ts   XP tablosu, seviye, seri + dondurma, takvim, rozetler, haftalık karar (saf, testli; XP hesabı yalnızca burada)
src/lib/gamification-server.ts  istatistikler, rozet senkronu, gün özeti, haftalık rapor/öneri (server-only)
src/lib/answer-check.ts   cevap kontrolü (SPEC 5.6, saf, testli)
src/lib/fsrs.ts           ts-fsrs sarmalayıcısı; ilk tekrar her zaman ertesi gün (testli)
src/lib/study/            grup çalışması durum makinesi, günün planı, sınav mantığı (saf, testli)
src/lib/new-words.ts      günün planı, "zaten biliyorum", grup sınavı kaydı (server-only)
src/lib/reviews.ts        tekrar kuyruğu, ilk cevap kuralı, oturum bitişi (server-only)
src/lib/daily-test-server.ts  günlük test: sabit soru listesi, kayıt (server-only)
src/lib/study/review-session.ts  tekrar durum makinesi: ana tur, "Bilemedim" ek turları (saf, testli)
src/lib/study/too-easy.ts "Çok kolay" (known + önceki durum, geri al) ve hızlı kontrol kuralları (saf, testli); too-easy-server.ts, quick-check-server.ts, /quick-check
src/lib/study/weighting.ts  zorluk ağırlığı, tohumlu ağırlıklı seçim, tekrar sınırı, yazılı soru yeri (saf, testli; SPEC 5.11); istatistikler word-stats-server.ts
src/lib/study/quiz-retry.ts  oturum sonu tekrar turu (en fazla 2; puana/FSRS'e girmez)
src/components/ui/undo-toast.tsx  "Geri al" bildirimi (useUndoToast)
src/components/quiz/quiz-session.tsx  ORTAK yazılı sınav bileşeni (grup sınavı, mini sınav, günlük test)
src/lib/placement.ts, placement-server.ts  seviye tespiti (saf + server-only); otomatik kayıt, kaldığı sayfa profiles.placement_page, bitiş placement_completed_at (placement_done_at artık okunmaz); kalıcı giriş src/components/placement/placement-entry.tsx
src/lib/sentences.ts, sentences-server.ts  cümle kurma: kelime sırası, görev, XP
src/lib/word-bank.ts, word-bank-server.ts  kelime bankası: URL filtreleri, durumlar, CSV/Anki TSV, sıfırlama, elle ekleme (search_words RPC)
src/lib/ai-budget.ts      yapay zekâ günlük bütçesi (ai_usage, AI_DAILY_LIMIT)
src/lib/ai-task.ts        BÜTÜN yapay zekâ çağrılarının giriş noktası: ai_enabled → bütçe + ai_usage → generateStructured; hata atmaz, sebep döner
src/lib/ai-fail-text.ts   yapay zekâ hata sebebi → Türkçe metin (tr.ai.fail; SPEC 7.1); ai_usage.reason/status_code her başarısız denemede yazılır
src/lib/dev/ai-mock.ts    sahte mod (AI_MOCK env / dev'de ef-ai-mock çerezi); testler Gemini kotası harcamaz
src/lib/answer-check-server.ts  sınav sonu toplu cevap kontrolü (tek istek, kabul listesine yazar)
src/lib/text/word-diff.ts kelime düzeyinde fark (cümle düzeltmesi); görünümü src/components/text/diff-view.tsx
src/lib/journal.ts, journal-server.ts, journal-topics.ts  günlük yazı (SPEC 7.3): kelime sayacı, kayıt + görev/XP, geri bildirim (tek istek), 100 hazır konu
src/lib/error-log.ts, error-log-server.ts  hata defteri (SPEC 7.4); yazma yalnızca log_errors RPC'siyle (aynı hata → times_seen artar)
src/lib/error-practice.ts, error-practice-server.ts  "Hatalarımdan çalış": soru üretimi, cevap kontrolü, kayıt (quiz_attempts error_review)
src/components/quiz/answer-parts.tsx  ORTAK cevap formu + sonuç paneli (kelime sınavı ve hata alıştırması)
src/hooks/use-hydrated.ts  onSubmit'li formların gönder düğmesi hidrasyona kadar kapalı (erken gönderim sayfayı yeniler)
e2e/support/            e2e ortak yardımcıları (helpers.ts) ve kota ön kontrolü (preflight.ts, global-setup.ts; sahte yapay zekâ + sahte Gutenberg)
e2e/fixtures/           deneme kitapları (test-book.epub/.pdf; scripts/make-test-books.py)
src/app/(app)/library, read/[id]  kitaplık ve okuyucu (SPEC 8.1); okuyucu (foliate-js, pdfjs-dist) yalnızca /read/[id]'de, next/dynamic ssr:false
src/lib/books/            kitap kuralları (books.ts), Gutenberg (gutenberg.ts + -server, sahte mod src/lib/dev/gutenberg-mock.ts), öneri listesi, books-server.ts (Storage + kayıt), IndexedDB kopyası (local-books.ts), tarayıcıda dosya/metin (book-file.ts)
src/lib/reading/          kök bulma (stem), kapsama (coverage), okuma zamanlayıcısı (timer), dokunulan kelime/cümle (text); reading-server.ts (dakika, görev, XP, özet), dictionary-server.ts (sözlük, "Desteme ekle")
src/components/reader, library  okuyucu (EPUB/PDF görünümü, özet) ve kitaplık ekranı (Kitaplar | Videolar sekmeleri)
src/components/dictionary  her yerde sözlük (SPEC 5.10): TEK sözlük kartı (word-sheet), DictionaryProvider ((app) düzeninde), <TappableText context disabled?> (kapalı yer = disabled; Türkçe parça lang="tr" ya da data-no-tap; fark görünümünde cümleye girmeyen data-tap-skip)
src/lib/reading/tap-detect.ts  dokunma algılayıcı (pointer olayları; iOS düz metinde click üretmeyebilir), deck-note.ts ("Desteme ekle" kaynağı book/video/manual + not öneki); eylemler src/app/(app)/dictionary/actions.ts
src/app/(app)/videos      video ve konu kütüphanesi (SPEC 8.2)
src/lib/videos/           YouTube adres kuralları + nocookie oynatıcı adresi (youtube.ts), katalog (catalog.ts, data/videos.json), konu önerisi kuralları (topics.ts), "Ne öğrendin" (video.ts); videos-server.ts, topics-server.ts, oembed-server.ts (sahte mod src/lib/dev/oembed-mock.ts)
src/components/videos     video listesi, oynatıcı, "Ne öğrendin", kelime ekleme, konu önerileri
src/app/(app)/ielts       IELTS ana ekranı, yazma (write/[task]) ve deneme ([id]) (SPEC 9.1)
src/lib/ielts/            görev ayarları, süre/aşım (tasks.ts), Task 1 verisi ve kuralları (chart-data.ts), band hesabı (band.ts; Writing görev bandı 0,5'e AŞAĞI), konu/taslak (prompt.ts), yerel bankalar (banks.ts; data/ielts-task1.json, data/ielts-task2.json), geri bildirim işleme (feedback.ts), ielts-server.ts
src/components/ielts      yazma ekranı, Task 1 grafiği ve band grafiği (elle SVG, renkler --series-1..8; Writing/Speaking ayrı çizgi), geri bildirim, hedef formu, Reading/Listening alıştırması ve sonucu
src/app/(app)/ielts/speaking, reading, listening  Speaking Part 1/2/3 ([part]) ve 4/3/2 (SPEC 9.2, 9.3), Reading/Listening (SPEC 9.4)
src/lib/ielts/speaking.ts, speaking-server.ts  Speaking bankası (data/ielts-speaking.json), deneme konusu/sonucu şemaları, kayıt + Konuşma görevi + tek istekli ses değerlendirmesi (ses sunucuya KAYDEDİLMEZ; bilgi notu onayı settings.speaking_ai_notice_at)
src/lib/ielts/practice.ts, practice-bank.ts, practice-server.ts  Reading/Listening şeması, kodla doğrulama ve cevap kontrolü, yerel bankalar (data/ielts-reading.json, data/ielts-listening.json); links.ts (doğrulanmış British Council adresi)
src/lib/speaking/         ses biçimi eşlemesi (audio-format.ts: webm→audio/webm, mp4→audio/m4a), süreler + görev (limits.ts), akıcılık (fluency.ts), cihazdaki ses (local-audio.ts, IndexedDB, son 10 deneme)
src/hooks/use-recorder.ts, use-speech-recognition.ts, use-speech-queue.ts  MediaRecorder (Türkçe hata sınıfları), Web Speech transkript yedeği, Listening metnini cümle cümle okuma
src/components/speaking   kayıt paneli, bilgi notu, Part 1/2/3 ve 4/3/2 oturumları, sonuç görünümleri
src/lib/text/word-count.ts  ORTAK kelime sayacı (günlük yazı + IELTS; kural testle belgeli)
docs/AP_SPEC.md, docs/AP_SOURCES.md  AP bölümünün şartnamesi ve kaynak kaydı (source_id); SPEC bölüm 16 buraya bağlanır
docs/DE_SPEC.md, docs/DE_SOURCES.md  Almanca bölümünün şartnamesi ve kaynak/lisans kaydı (source_id); SPEC bölüm 17 buraya bağlanır
data/de/                  Almanca içeriği: words.json (banka), candidates.json (veri hattı çıktısı), authored.json (Claude yazımı anlam + örnek; dilbilgisi yok), topic-words.json, grammar.json, sources.lock.json, verification.json (betik üretir); CC BY-SA 4.0
src/lib/de/               Almanca saf kurallar (içerik şeması, alıştırmalar, görev, plan, dilbilgisi dersleri grammar.ts) ve sunucu tarafı (de-server.ts: plan, tekrar, alıştırma, ders kaydı; de-placement-server.ts: seviye tespiti; server-only); grammar-verify.ts yalnızca de:verify ve içerik testi
src/app/(app)/german      Almanca rotaları (Çalış'tan açılır; alt menüde sekme yok): ana ekran, learn, review, practice, grammar + grammar/[id], placement, resources
src/components/de         Almanca kart, grup çalışması, tekrar, alıştırma, ders alıştırması (lesson-practice.tsx), cevap formu; seviye tespiti İngilizce PlacementBoard'u lang="de" ile kullanır
src/components/de         artikel düğmeleri, kart arka yüzü, alıştırma oturumu
data/ap/                  AP içeriği: subjects.json, csa/course.json (CED üniteleri, hedefler, ağırlıklar, kapsam dışı, tarih), csa/cards.json, csa/mcq-u1..u4.json, csa/verification.json (betik üretir)
src/lib/ap/               içerik şemaları ve kuralları (content.ts), Java işleri (java-jobs.ts, java-runner.ts, verify-hash.ts), plan + geri sayım (plan.ts), soru seçimi + Yanlışlarım (selection.ts), pratik durum makinesi (session.ts), Java renklendirici (java-highlight.ts), kaynak bağlantıları (resources.ts); ap-server.ts, due-server.ts (server-only)
scripts/ap-verify.ts, scripts/ap-verify/Verifier.java  AP içeriğini tek JVM'de derleyip çalıştıran doğrulayıcı
src/app/(app)/ap          AP ana ekranı, cards, practice, mistakes, resources (alt menüde sekme yok; Çalış'tan açılır)
src/components/ap         kod bloğu (data-no-tap), pratik oturumu, kart tekrarı, kayıt hatırlatma kartı; src/stores/ap-store.ts (pratik oturumu, persist)
src/lib/supabase/json.ts  JsonValue: NOT NULL jsonb kolonlarına yazarken (Supabase CLI 3.x tipleri)
src/lib/data-export.ts    "Verilerimi indir" JSON'u
src/stores/               Zustand + persist (localStorage) çalışma oturumları
src/components/study, quiz  kart, grup çalışması, sınav ekranları
src/components/today, me, badges  kutlama + haftalık kartlar, takvim + rozet vitrini, rozet bildirimi
src/lib/prompts/          yapay zekâ sistem talimatı + zod şeması + sahte cevap (görev başına bir dosya; ortak kurallar common.ts)
src/test/                 test kurulumu
supabase/migrations/      SQL migration'lar
scripts/                  tek seferlik betikler (seed, enrich-words)
data/                     kelime verisi (CC BY-SA 4.0, data/LICENSE)
```

Testler test ettikleri dosyanın yanında durur: `foo.ts` → `foo.test.ts`.

## Kod kuralları

- TypeScript `strict`. `any` kullanılmaz (ESLint hata verir). Gerekirse `unknown` + zod ile daralt.
- Yapay zekâ kodu yalnızca sunucuda çalışır: ilgili dosyalar `import "server-only";` ile başlar. Yapay zekâ anahtarı asla `NEXT_PUBLIC_` önekli olmaz.
- Bütün arayüz metinleri `src/i18n/tr.ts` dosyasında. Bileşenlere doğrudan Türkçe/İngilizce arayüz metni yazılmaz.
- Tarih hesapları yalnızca `src/lib/time.ts` üzerinden (`getStudyDate`, İstanbul saati, 04:00 gün sınırı). Başka yerde `new Date()` ile gün hesabı yapılmaz.
- Önce mobil. Klavye erişimi, görünür odak ve `prefers-reduced-motion` desteği korunur.
- Renk anlamları: yeşil = bildim (`success`), kırmızı = bilemedim (`danger`), sarı = neredeyse (`warning`).

## Gizli anahtar kuralları

- Anahtarlar yalnızca `.env.local` dosyasında durur (yayında Vercel ortam değişkenlerinde). Değişken listesi `.env.example` dosyasında, değerleri boş.
- Anahtarlar asla ekrana yazdırılmaz, loglanmaz, commit edilmez. `.env.local` içeriği okunup çıktıya basılmaz.
- `SUPABASE_SERVICE_ROLE_KEY` ve (isteğe bağlı) `SUPABASE_DB_PASSWORD` yalnızca yerelde kullanılır; Vercel'e ve repoya konmaz.
- Her commit öncesi `git status` ile kontrol edilir: `.env*` dosyalarından yalnızca `.env.example` görünebilir.

## Test kullanıcısı ve geliştirici araçları

- Otomatik testler ve Claude'un denemeleri **otomasyon hesabıyla** (`ALLOWED_EMAILS` içindeki `+e2e` adresi) yapılır: her çalıştırmada rastgele şifre alır, şifre yazdırılmaz, bitince veri temizlenir. Kullanıcının `+test` hesabının şifresine dokunulmaz.
- Elle denemeler ve ekran görüntülü kontroller **yalnızca test kullanıcısıyla** yapılır: `ALLOWED_EMAILS` içindeki `+test` adresi (`npm run users` ile şifresi belirlenir). Gerçek kullanıcının verisine dokunulmaz; gerçek veri silinecekse önce kullanıcıya liste gösterilip onay alınır.
- Ben → "Geliştirici araçları" (yalnızca `next dev`): Bugünü sıfırla, Tarihi 1 gün ileri al, N gün ileri al (aradaki günler açılmaz = kaçırılmış gün), Gerçek tarihe dön. Tarih kaydırma `ef-dev-day-offset` çerezinde; uygulamanın "şimdi"si `requireUser().now` / `getNow()` (`src/lib/dev/clock.ts`) üzerinden alınır. Production'da panel çizilmez, action'lar 404 döner, çerez yok sayılır.

## Çalışma kuralları

- İş bitti demeden önce `npm run lint`, `npm run typecheck` ve `npm test` çalıştırılır; hepsi geçmeli. Derlemeyi etkileyebilecek değişikliklerde (yapılandırma, bağımlılık, rota, sunucu/istemci sınırı, `server-only`) `npm run build` de çalıştırılır.
- Kayıt zamanları (`review_logs.created_at`, `quiz_attempts.created_at`) uygulamanın saatiyle (`now`) yazılır; böylece geliştirici aracıyla simüle edilen günde de "bugün" ve "son 7 gün" hesapları doğru çalışır.
- Her görevin sonunda değişiklikler **sormadan commit edilip push edilir** (kullanıcının 2026-11-25 tarihli kalıcı isteği: "her seferinde uyarmak istemiyorum"; kullanıcıya sorulmaz). Commit lint/typecheck/test geçtikten sonra yapılır. Öncesinde `git status` ile `.env*` (yalnızca `.env.example` hariç) ve gizli anahtar olmadığı kontrol edilir. Kullanıcının dışarıda tutulmasını istediği dosyalar (ör. enrich çalışırken `data/words.ngsl.json`) eklenmez. Raporda commit hash'i yazılır.
- **Her yerde sözlük (SPEC 5.10):** Uygulamaya eklenen her İngilizce öğrenme metni `<TappableText context=…>` ile sarılır. Cevabı ele verecek yerlerde (sınav sorusu, cevaptan/gönderimden önceki sorular) `disabled`. Sözlük kartı tektir (`DictionaryProvider`); yeni kart ya da ayrı arama eylemi yazılmaz.
- Form alanları kontrolsüz (ref/FormData) tutulur: telefonda sayfa tam yüklenmeden yazılan metin hidrasyonda kaybolmasın.
- Elle/kitaptan eklenen kelime (`source='manual'|'book'`) ve "dokunulmamış" kayıt kuralı: `status='new'` + `introduced_on` boş kayıt kelimeyi kuyruktan çıkarmaz; yalnızca elle/kitaptan eklenenler ve okuyucudan öne alınanlar (`user_words.prioritized_at`) devreden kelime gibi ertesi gün ilk sırada gelir (SPEC 5.1, 5.8; kural `isCarryoverCandidate`).
- Kitap dosyaları tarayıcıda IndexedDB'de ArrayBuffer olarak saklanır (Safari özel sekmede Blob yazamaz); anahtar kitap id + boyut, dosya değişmedikçe Storage'dan yeniden indirilmez (aylık 5 GB veri çıkışı). Testler gerçek Gutenberg'e ve YouTube oEmbed'e çıkmaz (`ef-gutenberg-mock` / `GUTENBERG_MOCK=1`, `ef-oembed-mock` / `OEMBED_MOCK=1`).
- Speaking sesi sunucuya ve Storage'a yazılmaz; yalnızca değerlendirme isteğinde bellekte kullanılır (server action gövdesi en fazla 4,5 MB, `next.config.ts`). Gemini'ye gönderimde türler `geminiAudioMime` ile eşlenir ve her dosyanın önüne "Recording N" etiketi eklenir (yoksa model kayıtları birleştirebiliyor). e2e: Chromium sahte mikrofon (`playwright.config.ts`), WebKit'te getUserMedia/MediaRecorder init script taklidi, uzun süreler `page.clock` ile.
- Alt menü (`src/components/nav/app-nav.tsx`) hidrasyondan sonra bir kez yeniden kurulur: hidrasyon bitmeden gezinilirse React öznitelik farkını düzeltmiyor, eski sekme seçili kalıyordu (WebKit'te görüldü).
- **AP içeriği (docs/AP_SPEC.md 1):** Her kart ve soru CED konusu + öğrenme hedefi + `source_id` taşır; kapsam dışı Java (char, önek ++, ifade içi atama …) ve resmi FRQ sınıf adları testle engellenir. Kod içeren her öğe `npm run ap:verify` ile gerçek Java'da doğrulanır; içerik değişip doğrulanmazsa `npm test` kırılır. Soru metinleri özgündür, College Board metni kopyalanmaz. JDK: Temurin 21 (`winget install EclipseAdoptium.Temurin.21.JDK`).
- **Almanca (docs/DE_SPEC.md):** Artikel, çoğul, çekim ve yardımcı fiil asla elle/tahminle yazılmaz; ham Wiktionary verisinden gelir ve `npm run de:verify` ile doğrulanır (içerik değişip doğrulanmazsa `npm test` kırılır). Dilbilgisi derslerinde (`data/de/grammar.json`) her tablo hücresi ve cevap bir dayanağa (`b`) bağlanır; dayanağı olmayan dilbilgisi bilgisi yazılmaz, kaynakla uyuşmayan soru değiştirilir. Bütün İngilizce kelime sorguları `lang='en'` ile ayrılır; Almanca verinin İngilizce akışa sızmadığını birim ve e2e testleri denetler. Ham dosyalar `.cache/` altında, repoya girmez.
- YouTube oynatıcısı yalnızca `youtube-nocookie.com` + `playsinline=1`, iframe `referrerpolicy="strict-origin-when-cross-origin"`; sitenin geneline `Referrer-Policy: no-referrer` eklenmez (YouTube "Error 153").
- Vercel fonksiyon bölgesi `fra1` (Frankfurt; `vercel.json` → `regions`): Supabase eu-central-1'e yakın olsun diye. Bölge değişirse her veritabanı sorgusu uzar.
- Yönlendirmelerde `request.nextUrl.origin` yerine `requestOrigin()` (`src/lib/request-origin.ts`) kullanılır: `dev:lan` ile `0.0.0.0` üzerinde çalışırken doğru adrese dönülür.
- SPEC'te olmayan bir karar gerekirse önce kullanıcıya sorulur, tahminle ilerlenmez.
- **Kota güvenliği:** e2e sahte yapay zekâ modu doğrulanmadan başlamaz (`/api/dev/preflight`, `e2e/global-setup.ts`, `scripts/e2e-dev.ts`); `+e2e` hesabı sahte mod dışında Gemini'yi hiç çağıramaz (`runAiTask`). Gerçek Gemini yalnızca `npm run ai:smoke` (en fazla 2 istek; `-- writing` yazma görevleri).
- **Elle denemeler en sonda, İstem 8 bittikten sonra toplu yapılır.** Her adımda kullanıcıdan deneme beklenmez. Her görev otomatik testlerle (birim testleri, Playwright, `+e2e` otomasyon hesabı) olabildiğince doğrulanır ve sonraki adıma geçmeye hazır bırakılır.
- Kullanıcının elle denemesi gereken her şey `docs/MANUAL_TESTS.md` dosyasında toplanır: hangi adım, ne denenecek, ne görülmeli. Bu liste her görevde güncellenir.

## Rapor formatı

Her görevin sonu şu üç başlıkla biter:

1. **Ne yaptım** — kısa.
2. **Nasıl denersin** — çalıştırılan otomatik testler ve sonuçları; elle deneme adımları burada değil, `docs/MANUAL_TESTS.md`'de (eklenen bölümler adıyla belirtilir).
3. **Senden istediklerim** — yalnızca gerçekten kullanıcının yapması gerekenler (şifre, hesap, anahtar, onay, karar, kullanıcının başlatması gereken komut). Deneme adımları buraya yazılmaz. Numaralı, en önemlisi önce. Yoksa: "Şu an senden bir şey gerekmiyor".
