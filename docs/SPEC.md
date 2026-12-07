# EnglishForge: Ürün ve Teknik Şartname (v1)

> Çalışma adı "EnglishForge". İstersen değiştir.
> Bu dosya repoda `docs/SPEC.md` olarak durur. Claude Code her aşamada buna bakar. Bir kural değişecekse önce bu dosya güncellenir.

---

## 0. Özet

Tek kullanıcılı bir İngilizce çalışma uygulaması. Bütün çalışma tek arayüzden yürür: günlük kelime ezberi (8'lik gruplar, çevrilen kartlar, yazılı sınavlar), aralıklı tekrar, cümle kurma, kelime bankası, seri ve motivasyon. Sonraki aşamalarda yapay zekâ geri bildirimi, günlük yazma, kitap okuyucu, video kütüphanesi ve IELTS hazırlığı eklenir.

Hedef kullanıcı: Emrullah. Seviyesi B1'in biraz altı. Hedefi Nisan–Mayıs 2028'de IELTS Academic 6,5, Ekim 2028'e kadar 7.

**Aşamalar**

| Aşama | İçerik | Ne zaman |
|---|---|---|
| 1. Çekirdek | Kelime kartları, 8'lik gruplar, grup sınavı, günlük test, FSRS tekrar, cümle kaydı, kelime bankası, seri ve motivasyon, Bugün ekranı | İlk |
| 2. Yapay zekâ | Akıllı cevap kontrolü, cümle kontrolü, günlük yazma ve geri bildirimi, hata defteri | Aşama 1 en az 1 hafta kullanıldıktan sonra |
| 3. Okuma ve keşif | Kitaplık ve okuyucu (dokun-çevir), video ve konu kütüphanesi | Sonra |
| 4. IELTS ve konuşma | Writing Task 1/2, Speaking Part 1–3, 4/3/2 akıcılık egzersizi, deneme takibi | Sonra |

---

## 1. İlkeler

1. **Önce öğrenme, sonra oyunlaştırma.** Gün yalnızca gerçek görevler bitince tamamlanır. Ödüller gerçek çalışmaya bağlıdır.
2. **Yapay zekâ isteğe bağlı.** Yapay zekâ kapalıyken ya da kota bittiğinde çekirdek özellikler (kartlar, sınavlar, tekrar, seri) eksiksiz çalışır.
3. **Ücretsiz katmanlara sığar.** Gemini ücretsiz katmanı, Supabase Free ve Vercel Hobby (bkz. bölüm 3).
4. **Önce mobil.** Telefonda tek elle kullanılır, masaüstünde klavye kısayolları vardır.
5. **Türkçe arayüz, İngilizce içerik.** Bütün arayüz metinleri tek dosyada (`src/i18n/tr.ts`) durur. İleride İngilizce arayüz seçeneği eklenebilsin.
6. **Basit tut.** Her özellik önce en sade hâliyle yapılır.

---

## 2. Teknoloji

| Katman | Seçim | Not |
|---|---|---|
| Çatı | Next.js (App Router), TypeScript `strict`, Tailwind CSS v4 | Kalem projesiyle aynı yığın |
| Veritabanı, kimlik, dosya | Supabase (Postgres, Auth, Storage), `@supabase/ssr` | Free plan |
| Yapay zekâ | Vercel AI SDK (`ai`, `@ai-sdk/google`), `zod` ile yapılandırılmış çıktı | Kalem'deki `src/lib/ai.ts` model-fallback deseni |
| Aralıklı tekrar | `ts-fsrs` | FSRS algoritması |
| İstemci durumu | Zustand (+ `persist` ile localStorage) | Yarıda kalan çalışma oturumu kaybolmasın |
| Test | Vitest (birim), Playwright (birkaç temel uçtan uca akış) | |
| PWA | Web manifest + ikonlar | Telefonda ana ekrana eklenebilsin |
| Okuyucu (Aşama 3) | EPUB için `foliate-js` ya da `epubjs`, PDF için `pdfjs-dist` | |
| Yayın | Vercel Hobby, GitHub'da herkese açık repo | Kod lisansı MIT |

---

## 3. Ücretsiz katman kararları

### Supabase Free
- Sınırlar: Proje başına 500 MB veritabanı, 1 GB dosya alanı, en fazla 50 MB'lık dosya yüklenebiliyor, proje 1 hafta hareketsiz kalınca duraklatılıyor. Free planda otomatik yedek yok.
- Kelime verisi birkaç MB tutar, sorun olmaz.
- **Duraklamayı önleme:** Günlük kullanım zaten yeter. Ek güvence olarak Vercel Cron günde bir kez `/api/cron/keepalive` adresini çağırır. Bu adres `CRON_SECRET` ile korunur ve veritabanına tek bir hafif sorgu yapar.
- **Yedek:** Ayarlar → "Verilerimi indir" butonu bütün verileri JSON olarak indirir. Haftalık raporda yedek hatırlatması olur.
- **Kitaplar (Aşama 3):** Sunucuya yüklenen kitap en fazla 50 MB. Kitaplıkta depolama göstergesi olur. Büyük dosyalar için "sadece bu cihazda sakla" (IndexedDB) seçeneği sunulur; bu kitaplar en fazla 200 MB. Aylık 5 GB veri çıkışını korumak için indirilen kitap dosyaları tarayıcıda saklanır (8.1).

### Gemini API ücretsiz katmanı
- Sınırlar proje başına uygulanır ve AI Studio'da görünür. Günlük istek sayısı gece yarısı Pasifik saatinde sıfırlanır.
- **Model adları koda yazılmaz.** `GEMINI_MODELS` ortam değişkeninden okunur, örneğin `GEMINI_MODELS=<flash-lite-modeli>,<flash-modeli>`. Güncel adlar AI Studio'dan alınır. Önce Flash-Lite denenir, hata ya da kota durumunda sıradaki modele geçilir.
- **İstekleri azalt:**
  - Bir sınavdaki belirsiz cevapların hepsi sınav sonunda tek istekte kontrol edilir.
  - Cümleler tek istekte kontrol edilir.
  - Kelime çevirileri bir kez üretilir ve veritabanında saklanır.
  - Günlük bütçe `AI_DAILY_LIMIT` (varsayılan 150). Her çağrı `ai_usage` tablosuna yazılır. Bütçe dolunca yapay zekâ özellikleri "yarın tekrar dene" moduna geçer.
  - **Uygulama bütçesi ≠ Google kotası (2026-12-05):** `AI_DAILY_LIMIT` uygulamanın kendi deneme sayacıdır (her model denemesi, başarısızlar dahil). Google'ın ücretsiz kotası ayrıdır: model ve Google projesi başına işler, aynı anahtarı kullanan her yer (yerel geliştirme, betikler, başka uygulamalar) aynı kotayı harcar ve gece yarısı Pasifik saatinde (TR 11:00, yaz saatinde 10:00) yenilenir. Uygulama Google kotasını önceden bilemez; ancak 429 cevabından anlar. Ayarlar'daki sayaç bu yüzden "Uygulamanın günlük sınırı: X/150 deneme (Google'ın kendi kotası ayrıdır)" der ve altında bugünkü son hatanın sebebini ve saatini gösterir.
- **Gizlilik:** Ücretsiz katmanda gönderilen içerik Google ürünlerini geliştirmek için kullanılabiliyor. Günlük ve yazı ekranlarında "Kişisel bilgi yazma" uyarısı ve bir "Yapay zekâya gönderme" anahtarı olur. Ses kaydı ilk kez değerlendirmeye gönderilmeden önce bir kerelik bilgi notu gösterilir ve onaylanması istenir (9.2); Ayarlar'ın yapay zekâ bölümünde notun kısa hali durur.
- **Kullanım şartları:** Gemini API şartlarında yaş şartı var. Anahtarın kimin hesabından alınacağına aileyle birlikte karar verilir. Uygulama yapay zekâ olmadan da kullanılabilir şekilde tasarlanır.

### Erişim güvenliği
- Uygulama herkese açık bir adreste çalışır. Bu yüzden **yalnızca `ALLOWED_EMAILS` listesindeki e-postalar giriş yapabilir**. Başkaları API kotasını harcayamaz.
- **Giriş yöntemi:** e-posta + şifre (Supabase `signInWithPassword`). Kayıt ekranı yoktur; Supabase'de kayıt kapalıdır. Hesaplar ve şifreler `scripts/create-users.ts` ile (service role, şifre terminalde gizli girilir) oluşturulur; e-posta doğrulaması gerekmez.
- **Yedek yöntem:** 6 haneli e-posta koduyla giriş (`signInWithOtp` + `verifyOtp`, `type: email`, yeni hesap açmaz). E-posta şablonunda `{{ .Token }}` gerektiği için kendi SMTP'n kurulana kadar kapalıdır (`EMAIL_CODE_LOGIN`).
- **Oturum süresi:** Oturum çerezi 400 gün, yenileme anahtarının süresi yok; her istekte oturum yenilenir. Telefonda bir kez girmek yeter.
- Bütün tablolarda RLS (Row Level Security) açık: `user_id = auth.uid()`.

---

## 4. Gün yapısı ve Bugün ekranı

- **Saat dilimi:** `Europe/Istanbul`.
- **Gün sınırı:** Gün saat 04:00'te başlar, Anki'deki gibi. Gece 01:00'de çalışırsan önceki güne sayılır. `DAY_START_HOUR` ile ayarlanabilir. Bütün tarih hesapları tek bir yardımcı fonksiyondan geçer: `getStudyDate(now)`.
- **Bugün ekranı** (ana sayfa):
  - Üstte seri sayısı, günlük ilerleme halkası (tamamlanan / zorunlu görevler), XP ve seviye.
  - Altta görev listesi, önerilen sırayla. Kilitli değildir, yalnızca Günlük test yeni kelimeler bitince açılır:
    1. **Tekrar:** Vadesi gelen kartlar. Kart yoksa kendiliğinden tamamlanmış sayılır.
    2. **Yeni kelimeler:** N kelime, 8'lik gruplar halinde.
    3. **Günlük test:** Yazılı.
    4. **Cümleler:** En az 3 (ayarlanabilir).
    5. **Günlük yazı** (Aşama 2): O gün en az 50 kelimelik bir yazı kaydedilince tamamlanır. Asgari kelime sayısına ulaşan bir IELTS Writing denemesi de (Aşama 4, 9.1) bu görevi tamamlar; ayrı bir IELTS görevi yoktur.
    6. **Hata tekrarı** (Aşama 2): Haftada 2 kez, Çarşamba ve Cumartesi görünür; hata defteri boşsa görünmez. "Hatalarımdan çalış" alıştırması bitince tamamlanır.
    7. **Okuma (15 dk)** (Aşama 3): O gün okuyucuda 15 dakika okununca tamamlanır (8.1).
    8. **Dinleme** (Aşama 3): Bir videodan sonra "Ne öğrendin?" (en az 2 cümle, en az 15 kelime) kaydedilince tamamlanır (8.2).
    9. **Konuşma** (Aşama 4): Speaking Part 1/2/3 ya da 4/3/2 kayıtlarından o gün toplam en az 2 dakika konuşulunca tamamlanır (değerlendirme başarısız olsa da sayılır, 9.2).
    10. **AP** (bölüm 16, `docs/AP_SPEC.md` 8): En az 10 soruluk bir AP pratik oturumu bitince ve o günün vadesi gelen AP kart tekrarları kalmayınca tamamlanır.
  - Ayarlar → "Zorunlu görevler": Günü tamamlamak için hangi görevlerin gerektiğini seçersin. Varsayılan 1–4; Günlük yazı, Hata tekrarı, Okuma, Dinleme, Konuşma ve AP varsayılan isteğe bağlıdır. O gün görünmeyen bir görev (ör. Pazartesi Hata tekrarı) zorunlu olsa da günü engellemez.
- **Gün tamamlanınca:** Kutlama ekranı (konfeti, kapatılabilir), "Gün tamamlandı", seri +1, günün özeti (kelime, doğruluk, süre, XP).

---

## 5. Kelime çalışması (Aşama 1, çekirdek)

### 5.1 Kelime kaynağı ve kart içeriği
- **Kaynak sırası:** NGSL 1.2 (2.809 kelime, sıklık sırasına göre) → NAWL (akademik). Kullanıcının elle eklediği kelime (elle, kitaptan ya da videodan) sıra beklemez: bitirilmemiş kelimeler gibi ertesi günün yeni kelimelerinde ilk sırada gelir ve o günün N kelimesinin içinde sayılır. Okuyucudan ya da videodan "Desteme ekle" denen ve henüz çalışılmamış (ya da seviye tespitinde "Biliyorum" denmiş) liste kelimesi de öne alınır (`user_words.prioritized_at`) ve aynı şekilde ilk sırada gelir.
- **NAWL ertelendi (2026-12-01 kararı):** Şu an yalnızca NGSL yüklü (`data/words.ngsl.json`). NAWL, NGSL'nin bitişine yaklaşınca (Ben'deki tahmini NGSL bitiş tarihine birkaç hafta kala) aynı zenginleştirme (`scripts/enrich-words.ts`) ve seed yoluyla eklenecek. Kod `source='nawl'`'ı zaten tanıyor. NAWL 1.2: 957 kelime, NGSL 1.2 ile birlikte kullanılmak üzere tasarlanmış. Lisans doğrulandı (https://www.newgeneralservicelist.com/new-academic-word-list, "CREATIVE COMMONS LICENSE" bölümü): "New Academic Word List by Browne, C., Culligan, B., and Phillips, J. is licensed under a Creative Commons Attribution-ShareAlike 4.0 International License." NGSL ile aynı lisans; türetilmiş veri `data/` altında CC BY-SA 4.0 ile yayınlanır.
- **Lisans:** NGSL ve NAWL, Creative Commons Attribution-ShareAlike 4.0 lisanslı. "Hakkında" sayfasında atıf yapılır. Repodaki türetilmiş veri dosyası (Türkçe anlamlarla birlikte) `data/` klasöründe aynı CC BY-SA 4.0 lisansıyla yayınlanır (`data/LICENSE`).
- **Kart alanları:**
  - `lemma`, kelime türü
  - Türkçe anlamlar (1–3)
  - Kabul edilen İngilizce alternatifler (eş anlamlılar, farklı yazımlar)
  - Kısa İngilizce tanım
  - İngilizce örnek cümle ve Türkçesi
  - Tahmini CEFR seviyesi
  - `is_function_word`: "the, of, and" gibi işlev kelimesi mi? İşlev kelimeleri kart olarak gelmez, yeni kelime kuyruğuna girmez ve seviye tespitinde gösterilmez.
- **İçerik kuralları** (zenginleştirme talimatı bunlara uyar):
  - Türkçe anlamlar kısa: her biri 1–3 kelime. Açıklama gerekiyorsa parantez içinde (cevap kontrolü parantezi yok sayar). Tekrarlanan anlam olmaz.
  - Fiillerin Türkçesi mastar (-mek/-mak). İngilizce fiiller "to" olmadan yazılır.
  - İlk Türkçe anlam en yaygın anlamdır. Tanım ve örnek cümle bu ilk anlamı kullanır.
  - Alternatifler yalnızca ilk anlamda eşdeğer ve sınavda doğru sayılabilecek kelimelerdir. Emin değilse boş bırakılır.
- **Zenginleştirme:** Tek seferlik çalıştırılan `scripts/enrich-words.ts` betiği Gemini ile 25'erli partiler halinde Türkçe anlam, alternatif, tanım ve örnek üretir.
  - Sonucu `data/words.ngsl.json` dosyasına yazar.
  - Kaldığı yerden devam edebilir. Kota dolarsa ertesi gün sürer.
  - Seed betiği bu JSON'u veritabanına yükler.
  - Anlamı boş kalan kelimeler yeni kelime kuyruğuna alınmaz.
  - Kullanıcı her anlamı kelime bankasından düzenleyebilir.
- **Telaffuz:** Tarayıcının ücretsiz `speechSynthesis` özelliği kullanılır. Ayarlarda en-US / en-GB seçimi olur.

### 5.2 Seviye tespiti (ilk açılış)
- "Bildiklerini işaretle" ekranı NGSL'nin ilk yaklaşık 1.000 kelimesini 50'li sayfalarda gösterir. Her kelimede "Biliyorum / Bilmiyorum" seçilir.
- "Biliyorum" denen kelime `known` durumuna geçer ve yeni kelime kuyruğuna girmez. Böylece "the, have" gibi kelimelerle zaman kaybedilmez.
- Telefonda hızlı kullanım: her satırda büyük iki buton, her sayfada "Hepsini biliyorum / Hepsini bilmiyorum" kısayolları. Varsayılan seçim "Bilmiyorum".
- Daha önce "Biliyorum" denen kelimede "Bilmiyorum" seçilirse kelime kuyruğa geri döner (sıfırlama, 5.8). Çalışılan kelimeler (bugünün planında, öğreniliyor, tekrarda, askıda) "Çalışılıyor" olarak gösterilir, burada değiştirilemez.
- **Otomatik kayıt (2026-12-02):** Her işaret ve "Hepsini …" kısayolu kısa bir gecikmeyle (~0,5 sn) hemen kaydedilir; sayfa yarıda kapansa bile işaretler kaybolmaz. Sayfa gizlenince ve "Bugün'e dön"de bekleyen kayıt hemen gönderilir, onay sorulmaz. Sayfa düğmeleri yalnızca gezinir.
- **İlerleme:** Kaldığı sayfa `profiles.placement_page`'de tutulur: bir sayfada işaret yapılınca o sayfa, "Sonraki sayfa" ile yeni sayfa yazılır; geri gidince azalmaz. Bitiş yalnızca son sayfada "Bitir" ile olur (`profiles.placement_completed_at`). "Şimdilik bitir" yalnızca Bugün'e döner, testi bitirmez.
  - `placement_page` boşsa (eski kayıt) kaldığı sayfa, `known` işaretli en yüksek sıralı placement kelimesinin sayfasından sonraki sayfa sayılır (veri yazılmadan).
  - Eski `profiles.placement_done_at` artık okunmaz.
- **Bugün kartı:** Hiç başlanmadıysa "Seviye tespiti → Başla" daveti, başlandıysa küçük "Seviye tespitine devam et (X/Y)" kartı (X = bitirilen sayfa = kaldığı sayfa − 1, Y = toplam sayfa). Tamamlanana kadar durur, gizlenemez. Devam kaldığı sayfadan açılır.
- **Kalıcı giriş:** Kelimeler sayfasında ve Ben sayfasında "Seviye tespiti (X/Y)"; tamamlandıysa "Yeniden yap". Yeniden yapınca 1. sayfadan başlar, önceki işaretler seçili gelir (silinmez); istenen kelime "Bilmiyorum"a çevrilince kuyruğa döner. Ayarlar'daki giriş de kalır.
- **Çakışma kuralı (devam ederken çalışılan kelimeler):** Seviye tespiti yalnızca hiç dokunulmamış kelimeyi değiştirir (`user_words` satırı yok ya da `status='new'` + `introduced_on` boş). Bugünün planındaki, öğrenilen, tekrardaki, askıdaki ve devreden kelimeler "Çalışılıyor" görünür, değiştirilemez; sunucu da yalnızca dokunulmamış satırı günceller. Devam etmek günün planını, FSRS alanlarını ve `review_logs`'u değiştirmez. "Bilmiyorum"a çevrilen `known` kelime yalnızca kuyruktaki sırasına döner, o günün (sabit) planına girmez. Okuyucudan öne alınmış (`prioritized_at`) dokunulmamış kelime "Biliyorum" denirse `known` olur ve öne alma etkisizleşir.
- Yeni kelime tanıtılırken her kartta "Çok kolay, bir daha sorma" düğmesi olur (eski adı "Bunu zaten biliyorum"; 5.2b).

### 5.2a Hızlı kontrol ("Bunları biliyor musun?", 2026-12-05)
Amaç: Son yeni kelimelerin çoğu "çok kolay" geliyorsa, sıradaki kelimeleri tek tek öğrenmek yerine bir listede hızlıca işaretlemek.
- **Pencere:** En son tanıtılan 16 kelime (`introduced_on` dolu, NGSL ya da elle; en yeniden eskiye, eşitlikte büyük `id` önce).
- **Tetik:** Pencerede en az 8 kelime varsa ve bunların en az %60'ı (16 kelimede 10) "kolay" işaretliyse (`known_reason` `too_easy` ya da `already_known`) Bugün ekranında öneri kartı çıkar: "Son kelimelerin çoğu kolay geldi. Sıradaki 20 kelimeye hızlıca bakalım mı?" → "Başla / Şimdi değil".
- **Önce seviye tespiti:** Seviye tespiti bitmemişse (`placement_completed_at` boş) hızlı kontrol önerilmez; tetik olsa bile mevcut "Seviye tespitine devam et" kartı durur.
- **Liste:** Kuyruğun başındaki 20 dokunulmamış NGSL kelimesi (`next_fresh_words` sırası; bugünün planındaki ve devreden kelimeler hariç).
- **Ekran:** Seviye tespiti satırlarıyla aynı: her satırda "Biliyorum / Bilmiyorum", varsayılan "Bilmiyorum", "Hepsini biliyorum / bilmiyorum" kısayolları. Seçimler "Kaydet" ile tek seferde yazılır (20 kelime küçük; otomatik kayıt gerekmez). "Biliyorum" → `known` (`known_reason='quick_check'`), "Bilmiyorum" → dokunulmaz, kuyruktaki sırasında kalır. Seviye tespitindeki çakışma kuralı geçerlidir (yalnızca dokunulmamış kelime değişir).
- **Zincir:** Bir turda 20 kelimenin en az 16'sı (%80) biliniyorsa sonuçta "20 kelime daha?" sorulur. Günde en fazla 5 tur (100 kelime).
- **Durma:** Bir turda 8'den az kelime biliniyorsa öneri 7 gün çıkmaz. "Şimdi değil" öneriyi 3 gün erteler. İkisi de `profiles.quick_check_snooze_until`'e yazılır (bu tarihe kadar, o tarih dahil, öneri yok).
- Günün turları `study_days.tasks.quick_check.rounds` ile sayılır. Hızlı kontrol bir görev değildir, XP vermez.
- Kurallar `src/lib/study/too-easy.ts`'te saf ve testlidir.

### 5.2b "Çok kolay, bir daha sorma" (2026-12-05)
- **Nerede:** Yeni kelime kartında (grup çalışması), tekrar kartında (çevrildikten sonra ve yazılı soru sonucunda), grup sınavında ve günlük testte (cevaptan sonraki sonuç panelinde). Mini sınavda yoktur.
- **Ne yapar:** Kelime `known` olur: `known_reason='too_easy'`, `known_at=şimdi`, önceki durum `status_before_known`'a yazılır. FSRS alanlarına ve geçmişe (`review_logs`) dokunulmaz. Kelime tekrarlardan, günlük testten, sınavlardan ve cümle önerilerinden çıkar.
- **Geri al bildirimi:** Basınca ekranın altında 6 sn "“word” artık sorulmayacak · Geri al" bildirimi çıkar. "Geri al" kelimeyi önceki durumuna aynen döndürür (FSRS değişmediği için kart kaldığı yerden devam eder). Bildirim klavyeyle erişilebilir, `prefers-reduced-motion`'da kayarak gelmez.
- **Yeni kelimede:** Bugünün planındaki kelimenin yerine kuyruktaki sıradaki kelime aynı gruba girer (5.3). Grubun sınavı yapılmışsa yerine kelime gelmez. Geri alınan yeni kelime planın sonuna değil, kuyruktaki sırasına döner (`status='new'`).
- **Tekrarda:** Kart oturumdan (ana tur ve "Bilemedim" ek turu) çıkar. O gün ilk cevabı verilmediyse FSRS'e hiçbir şey yazılmaz.
- **Sınavda:** Cevap ve puan olduğu gibi kalır. Kaydederken `known` kelime FSRS'e işlenmez (grup sınavında kart oluşmaz; kelime `known` kalır ve `introduced_on` korunur).
- **Kelime bankasında** "Zaten biliyordum" filtresinde görünür. Detayda "Çok kolay olarak işaretledin (tarih)" ve "Geri al" düğmesi olur; "Geri al" önceki duruma döndürür (sıfırlamadan farklı: FSRS ve geçmiş korunur). Önceki durum bilinmiyorsa (eski kayıt, seviye tespiti) "Geri al" sıfırlama gibi davranır (5.8).

### 5.3 Grup çalışması (kullanıcının tarif ettiği akış)
- Günün yeni kelimeleri kuyruktaki sıradaki N kelimedir. 8'lik gruplara bölünür, son grup daha küçük olabilir.
- Günün kelimeleri ve grupları gün ilk açıldığında belirlenir ve gün içinde değişmez (`study_days.tasks.new_words.plan`). Yalnızca "Çok kolay, bir daha sorma" (eski "Bunu zaten biliyorum") denen kelimenin yerine kuyruktaki sıradaki kelime aynı gruba girer (5.2b).
- Bir gün bitirilmeyen kelimeler (`status='new'`) ertesi gün önce gelir ve o günün N kelimesinin içinde sayılır.
- İşlev kelimeleri ve Türkçe anlamı boş kelimeler kuyruğa girmez.
- **Kart:**
  - Ön yüz: Türkçe anlam ve kelime türü.
  - Dokununca ya da Space tuşuyla döner.
  - Arka yüz: İngilizce kelime, telaffuz butonu, örnek cümle.
- Arka yüz görünce iki buton çıkar: **Bilemedim** (kısayol 1) ve **Bildim** (kısayol 2).
- **Tur mantığı:**
  - Bir tur, gruptaki aktif kelimelerin sırayla gösterilmesidir.
  - Son kelimeden sonra başa dönülür (döngü).
  - "Bildim" denen kelime aktif listeden çıkar, sonraki turda gelmez.
  - "Bilemedim" denen kelime listede kalır.
  - Her yeni turda sıra karıştırılır, böylece sıra ezberlenmez. Ayarlardan kapatılabilir (`shuffle_rounds`).
  - Kullanıcı istediği an okla ileri ya da geri gidebilir. Döngü sonsuzdur.
- **Aktif kelime kalmayınca** "Bu grubu bir daha çalışmak ister misin?" sorusu çıkar:
  - **Evet:** Gruptaki 8 kelimenin hepsi yeniden aktif olur, yeni tur başlar.
  - **Hayır:** Grup sınavına geçilir.
- **Grup sınavı** (kart çevirme yok, cevap yazılır):
  - Gruptaki her kelime bir kez sorulur.
  - Yön ayarı: Varsayılan **Karışık** (yarısı Türkçe → İngilizce yazılır, yarısı İngilizce → Türkçe). Ayarlardan yalnızca TR→EN ya da yalnızca EN→TR seçilebilir.
  - Cevaplar bölüm 5.6'ya göre kontrol edilir. Her cevaptan hemen sonra geri bildirim gösterilir (doğru / neredeyse / yanlış, yanlışsa doğrusu). Enter ile sonraki soruya geçilir.
  - **Oturum sonu tekrar (2026-12-05):** Son sorudan (ve toplu yapay zekâ kontrolünden) sonra yanlış cevaplanan kelimeler bir kez daha sorulur ("Yanlışları bir daha soralım"); yine yanlışsa bir tur daha (en fazla 2 ek tur). Ek tur cevapları puana, kayda ve FSRS'e girmez, sunucuya gönderilmez; yalnızca hatırlamayı pekiştirir. Ek turdan "Atla" ile çıkılabilir. Sonra sonuç ekranı açılır.
  - Sonuç ekranında puan ve yanlışlar listesi olur. İsteğe bağlı "Yanlışları tekrar çalış" seçeneği yalnızca yanlış kelimelerle kısa bir kart döngüsü ve mini sınav açar.
  - Sınav bitince grubun her kelimesi FSRS kartına dönüşür. İlk sınavda doğru bilinen kelime `Good`, yanlış bilinen `Again` olarak işlenir.
  - Yeni kartın **ilk tekrarı her zaman ertesi çalışma günüdür** (Good ya da Again fark etmez). İkinci tekrardan itibaren FSRS'in hesapladığı aralık geçerlidir. FSRS kısa süreli öğrenme adımları kapalıdır (`enable_short_term: false`).
  - Sonuç ekranında, kaydetmeden önce yanlış cevaplara itiraz edilebilir; sonuç "Kaydet" ile yazılır.
  - Sonra bir sonraki grup açılır.
- Oturum durumu Zustand ve localStorage'da tutulur. Sayfa yenilense ya da telefon kapansa kaldığın yerden devam edersin.

### 5.4 Günlük test
- Bütün gruplar bitince açılır.
- **İçerik:**
  - Bugünün bütün yeni kelimeleri
  - Zor kelimelerden en fazla 8 tanesi, ağırlıklı seçimle (5.11)
  - Sıra karışık, cevaplar yazılı, yön karışık.
- Soru listesi testin ilk açılışında `study_days.tasks.daily_test.wordIds`'e sabitlenir; gün içinde değişmez. Bugünün kelimelerinden "çok kolay / zaten biliyorum" denenler sorulmaz.
- Yanlışlar oturum sonunda bir kez daha sorulur (5.3'teki oturum sonu tekrar kuralı).
- Sonuç yüzde olarak kaydedilir (`study_days.daily_test_score`). Yanlış yapılan kelimeler FSRS'te `Again` olarak işlenir; doğrular FSRS'i değiştirmez. Kaydetmeden önce itiraz edilebilir.
- **Günün ilk cevabı kuralı (2026-12-05):** Kelime o gün zaten FSRS'e işlendiyse (bugün grup sınavında kart oldu ya da bugün tekrar edildi; `last_review` bu çalışma gününde) günlük testteki yanlış FSRS'i değiştirmez. Yanlış yine `review_logs`'a yazılır ve 5.11'deki ağırlığı artırır. Bugün işlenmemiş kelimedeki yanlış `Again` olur. Kaydederken `known` olan kelime FSRS'e işlenmez.
- XP: doğru cevap başına 3, tam puana +50.
- Görevin tamamlanması için testi bitirmek yeter, puan şartı yoktur. Puan, haftalık ayarlamada kullanılır (5.9).

### 5.5 Tekrar (FSRS ile aralıklı tekrar)
- Her gün vadesi gelen kartlar gösterilir.
- Kart Türkçe yüzle başlar, çevrilince İngilizcesi görünür. Butonlar: **Bilemedim** = `Again`, **Bildim** = `Good`. Ayarlardan dörtlü düzene (Again / Hard / Good / Easy) geçilebilir.
- Her 5 tekrar kartından biri yazılı sorulur, böylece aktif hatırlama yapılır. Ayarlardan değiştirilebilir (`typed_review_every`, 0 = kapalı). Yazılı soru TR→EN'dir; notu cevaptan hesaplanır (doğru/neredeyse = Good, yanlış = Again, itiraz edilebilir).
- "Bilemedim" (Again) denen kartlar ana turdan sonra bir kez daha gösterilir ve "Bildim" denene kadar döngüde kalır. Bu ek turlar FSRS'i etkilemez: **FSRS'e yalnızca kartın o günkü ilk cevabı işlenir** (sunucu, aynı gün ikinci cevabı yok sayar).
- Tekrar edilen kart aynı gün yeniden vadeye girmez (en erken ertesi gün 04:00).
- Oturum bitince Tekrar görevi tamamlanır. Vadesi gelen kart yoksa görev kendiliğinden tamam sayılır.
- Hedef hatırlama oranı (desired retention) 0,90. Ayarlardan değiştirilebilir.
- "Bugünün tekrarları": vadesi bu çalışma günü bitmeden (ertesi gün 04:00'ten önce) gelen kartlar.
- Günlük tekrar üst sınırı 150 (ayarlanabilir; o gün yapılan tekrarlar dahil). Fazlası ertesi güne kayar ve uyarı gösterilir.
  - **Sınır aşılınca (2026-12-05):** Vadesi gelen kartlar sınırdan fazlaysa önce en zorlar alınır (5.11 ağırlığı büyükten küçüğe, eşitlikte eski vade önce); seçilen kartlar yine vade sırasıyla gösterilir. Sınır aşılmıyorsa sıra değişmez (vade sırası).
- Yazılı soru (`typed_review_every` = N) her N kartlık blokta bir kez sorulur ve o blokun en ağır kartına düşer (eşitlikte blokun son kartı). Bloktaki kart sayısı N'den azsa (son blok) yazılı soru yoktur.
- Kart çevrilince ve yazılı soru sonucunda "Çok kolay, bir daha sorma" düğmesi olur (5.2b).

### 5.6 Cevap kontrol kuralları
1. **Normalizasyon:**
   - Küçük harfe çevrilir. Türkçe için `toLocaleLowerCase('tr')` kullanılır (I/ı ve İ/i sorunu olmasın).
   - Baştaki ve sondaki boşluklar, noktalama ve fazla boşluklar temizlenir.
   - İngilizcede baştaki `to ` (fiiller) ve `a / an / the` yok sayılır.
   - Türkçede baştaki "bir" ve parantez içindeki açıklamalar yok sayılır.
2. **Doğru:** Kabul edilen cevaplardan biriyle birebir eşleşme.
3. **Neredeyse:** 5 ve daha uzun harfli kelimelerde Damerau-Levenshtein mesafesi 1 ise doğru sayılır ama yazım uyarısı gösterilir. 4 harf ve daha kısa kelimelerde tam eşleşme gerekir.
4. **Belirsiz:** Eşleşme yoksa ve yapay zekâ açıksa, sınav sonunda bütün belirsiz cevaplar **tek istekle** sorulur: "Bu cevap bu kelimenin geçerli bir anlamı mı?" Cevap doğru/yanlış ve kısa bir açıklamadır. Yapay zekânın kabul ettiği cevap o kelimenin kabul listesine eklenir, bir daha sorulmaz.
5. **Yapay zekâ kapalıyken:** Eşleşmeyen cevap yanlış sayılır. Ama "Aslında doğruydu" itiraz butonu olur. İtiraz edilen cevap kabul listesine eklenir ve sonuç düzeltilir.
6. **Kabul listeleri yöne göre ayrıdır:** TR→EN sorusunda itirazla kabul edilen İngilizce cevap `accepted_answers_en`'e, EN→TR sorusunda kabul edilen Türkçe cevap `accepted_answers_tr`'ye eklenir. Bir yönde kabul edilen cevap diğer yönde doğru sayılmaz.
7. Aşama 1'de yapay zekâ bağlı olmadığı için "belirsiz" sonuç yanlış sayılır ve itiraz edilebilir. **Aşama 2'de bağlandı** (7.2):
   - Yapay zekâ açıkken eşleşmeyen cevabın anında geri bildirimi "Emin değilim — sınav sonunda yapay zekâ kontrol edecek" olur; itiraz butonu yine vardır.
   - Toplu kontrol grup sınavında ve günlük testte son sorudan sonra, tekrarda ana tur bitince (ek turlardan önce) yapılır. Kontrol bitmeden "Kaydet" çıkmaz; FSRS'e not kontrolden sonra yazılır.
   - Kabul edilen cevap kontrol anında sunucuda o yönün kabul listesine yazılır; sınav kaydı sunucuda yeniden puanlandığında "doğru" çıkar. `review_logs.ai_checked` işaretlenir.
   - Bütçe dolarsa ya da Gemini hata verirse sebebe göre Türkçe mesaj gösterilir (kota / yoğun / bağlantı …, 7.1); belirsiz cevaplar yanlış sayılır ve itiraz edilebilir.
   - Mini sınav (kaydedilmez) yapay zekâya gitmez.

### 5.7 Cümle kurma
- Bugünün kelimelerinden en az 3 tanesiyle cümle kurulur (ayar: 3–8). Kelime seçicide sınavda yanlış yapılan kelimeler önce önerilir.
- Bütün cümleler kaydedilir. Aşama 1'de yapay zekâ kontrolü yoktur. Kendin kontrol etmen için kelimenin örnek cümlesi yanında gösterilir.
- Aşama 2'de bütün cümleler tek istekte kontrol edilir (bkz. 7.2): "Cümlelerimi kontrol et (N)" butonu günün kontrol edilmemiş cümlelerini (istekte en fazla 20) gönderir. Kontrol edilen cümle tekrar gönderilmez.
- Zorunlu sayıdan fazla kurulan cümle ek XP verir: her cümle 15 XP (zorunlular ve fazlası).
- "Bugünün kelimeleri" günün planındaki kelimelerdir ("zaten biliyorum" denenler hariç). O gün plan yoksa son 7 günde tanıtılıp çalışılan kelimeler önerilir.
- Bugün kurulan cümle sayısı zorunlu sayıya ulaşınca Cümleler görevi tamamlanır.

### 5.8 Kelime bankası
- Bütün kelimeler liste ya da kart görünümünde.
  - **Arama:** Türkçe ya da İngilizce.
  - **Filtre:** Durum (yeni / öğreniliyor / tekrarda / oturmuş / zaten biliyordum / askıya alındı), kaynak, CEFR, eklenme tarihi.
  - **Sıralama:** Alfabetik, tarih, zorluk.
- **Kelime detayı:**
  - Anlamlar (düzenlenebilir) ve örnekler
  - Senin kurduğun cümleler
  - Geçmiş: her tekrar ve sınav cevabı
  - Sonraki tekrar tarihi ve tahmini hatırlama olasılığı
- **Eylemler:** Anlamı düzenle, alternatif ekle, askıya al, sıfırla, "Çok kolay"ı geri al (5.2b), elle kelime ekle. Yapay zekâ açıksa anlamlar otomatik doldurulur (günlük bütçe kontrolüyle, `ai_usage`).
  - "Oturmuş" = tekrarda ve aralığı en az 21 gün.
  - Anlam düzenleme liste kelimesinde kullanıcının özel anlamlarına (`user_words.custom_tr`), elle eklenen kelimede kelimenin kendisine yazılır. Alternatif `accepted_answers_en`'e eklenir.
  - Hiç görülmemiş kelimede düzenleme "dokunulmamış" bir kayıt açar (`status='new'`, `introduced_on` boş); kelime kuyruktaki sırasını korur.
  - **Sıfırla:** Kelime hiç görülmemiş gibi olur (`status='new'`, `introduced_on` boş, FSRS alanları varsayılan). Özel anlamlar, alternatifler ve geçmiş korunur. NGSL kelimesi kuyruktaki sırasına, elle eklenen kelime ertesi günün başına döner.
  - **Askıya al:** Kelime ne yeni kelimelerde ne tekrarda görünür. Askıdan çıkınca kartı varsa FSRS durumuna döner.
- **Dışa aktarma:** CSV ve Anki uyumlu TSV (mevcut filtrelerle).
- **Verilerimi indir** (Ayarlar): Kullanıcının bütün tabloları (kitap kayıtları, okuma oturumları, sözlük önbelleği, videolar ve konu önerileri, AP kart durumları, pratik oturumları ve cevapları dahil; kitap dosyaları hariç) ve elle/kitaptan/videodan eklediği kelimeler tek JSON dosyası olarak iner.

### 5.9 Uyarlamalı günlük kelime sayısı
- Başlangıç: Günde 8 kelime (1 grup).
- Her Pazar son 7 gün değerlendirilir:
  - **Artır (+4, en fazla 24):** En az 6 gün tamamlanmışsa, günlük test ortalaması en az %85'se, tekrar doğruluğu en az %85'se ve günlük ortalama tekrar sayısı 80'in altındaysa.
  - **Azalt (−4, en az 4):** Günlük test ortalaması %70'in altındaysa, tekrar doğruluğu %75'in altındaysa, günlük ortalama tekrar 120'nin üstündeyse ya da 3 veya daha fazla gün kaçırılmışsa.
  - Aksi halde sayı değişmez.
- Karar otomatik uygulanmaz. Pazartesi Bugün ekranında gerekçesiyle birlikte bir öneri kartı çıkar: "Uygula / Şimdilik kalsın". Ayarlardan elle de değiştirilebilir.
  - Değerlendirilen hafta Pazartesi–Pazar'dır. Pazar günkü rapor o haftanın (o ana kadarki) verisiyle bir önizleme gösterir; Pazartesi kartı biten haftanın kesin kararıdır.
  - Kart yalnızca sayı değişecekse çıkar. Pazartesi açılmadıysa o haftanın ilk açılışında çıkar ve karar verilene kadar (o hafta içinde) görünür. Verilen karar `profiles.weekly_decision_week` (haftanın Pazartesi'si) ile kaydedilir.
  - Veri yoksa ilgili koşul tetiklenmez (ör. hiç günlük test yoksa "test ortalaması" koşulu ne artırır ne azaltır). Tekrar doğruluğu: `review`/`typed_review` cevaplarından Good ve üstü oranı. Kaçırılan gün = 7 − tamamlanan gün (donmuş günler de kaçırılmış sayılır).
- Grup boyu varsayılan 8. Ayarlardan 6–10 arasında değiştirilebilir. 8'e bölünmeyen sayılarda son grup küçük olur, örneğin 12 kelime = 8 + 4.

### 5.10 Her yerde sözlük (dokununca anlam, 2026-12-02)
- Uygulamadaki İngilizce öğrenme metinlerinde bir kelimeye dokununca (masaüstünde tıklayınca) okuyucudaki sözlük kartı açılır. Tek kart, tek kural: anlam önce kelime bankasından (kök ve orijinal biçim), sonra `word_lookups` önbelleğinden, sonra yapay zekâdan (kelime + cümle tek istek). Günlük 40 sözlük isteği sınırı her yerde ortaktır (8.1).
- **Dokunma:** Tek dokunuş kelimeyi seçer. Parmak 10 px'ten fazla kayarsa, 600 ms'den uzun basılırsa ya da metin seçiliyse dokunma sayılmaz (kaydırma ve metin seçme bozulmaz). Bağlantı, düğme ve yazı kutularındaki dokunuşlar sözlüğü açmaz. Kart ekranın altından açılır, en fazla ekranın %70'i kadar uzar, içi kayar; 360 px'te taşmaz.
- **Açık yerler:** Kelime kartının arka yüzü (çevrildikten sonra: kelime ve örnek cümle), kelime bankası (örnek cümle, tanım, kendi cümlelerin), cümle kurma (hedef kelime, örnek cümle, kayıtlı cümleler, düzeltme ve hatalar), günlük yazı (konu, yazı, düzeltme, hatalar, daha iyi kelimeler), hata defteri, sınavların cevaptan sonraki doğru cevapları ve sonuç listeleri, hata alıştırmasının cevaptan sonraki doğru cevabı, video başlıkları ve "Ne öğrendin" geri bildirimi, IELTS Writing sorusu, yanıtı ve geri bildirimi, IELTS Reading metni (gönderimden önce de), Reading/Listening sonuç ekranı (sorular, cevaplar, metin, Listening metni), Speaking konu, kart, sorular, transkriptler ve geri bildirim, okuyucu özet geri bildirimi, haftalık "en zor kelimeler".
- **Kapalı yerler (cevabı ele vermesin):** Sınav/test sorusundaki kelime (grup sınavı, mini sınav, günlük test, yazılı tekrar), hata alıştırması sorusu (cevaptan önce), Reading/Listening soruları ve şıkları ile Listening yedek metni (gönderimden önce), kartın arka yüzü (çevrilmeden önce), seviye tespiti listesi, bütün yazı kutuları, canlı konuşma transkripti.
- **"Desteme ekle":** 8.1'deki kurallarla. Kelime listede yoksa kaynak kitapta `book`, videoda `video`, diğer her yerde `manual` olur; örnek cümlesi dokunulan cümle. Listede varsa öne alınır ve cümle `user_words.notes`'a ekranın adıyla (ör. "Günlük: …") yazılır.


### 5.11 Zorluk ağırlığı (2026-12-05)
Zor kelimeler daha sık, kolaylar daha seyrek gelsin diye her öğreniliyor/tekrardaki kelimeye bir ağırlık hesaplanır (`src/lib/study/weighting.ts`, saf ve testli):

`ağırlık = 1 + 2·min(son 14 gündeki yanlış, 3) + 1,5·min(lapses, 4) + max(0, (difficulty − 5) / 2) + (stability < 7 gün ise 1) − (son 3 cevap doğruysa 1)`, en az 0,5.

- "Yanlış" ve "son 3 cevap" `review_logs`'tan okunur (bütün türler: tekrar, yazılı tekrar, grup sınavı, günlük test). Oturum içi ek tur cevapları kaydedilmediği için sayılmaz.
- **Günlük testin ek kelimeleri:** Aday havuzu = öğreniliyor/tekrardaki kelimelerden son 14 günde yanlışı olan, `lapses ≥ 2` ya da `difficulty ≥ 7` olanlar (bugünün kelimeleri hariç). En fazla 8 kelime, ağırlıkla orantılı olasılıkla, tekrarsız seçilir. Rastgelelik tarih + kullanıcıdan türetilen tohumla deterministiktir (liste zaten günlük sabitlenir).
- **Tekrar:** Sınır aşılınca seçim ve yazılı sorunun yeri (5.5).
- **Grup sınavı:** Gruptaki her kelime zaten bir kez sorulur; ağırlık seçim yapmaz. Zorlar oturum sonu tekrarda yeniden gelir.
- **Hata defteri** kelime değil dilbilgisi hatası tutar (`error_log.norm_key`); kelimeyle güvenilir eşleşmediği için ağırlığa girmez.
- FSRS'e yalnızca günün ilk cevabı işlenir; ağırlık ve oturum içi tekrarlar FSRS'i değiştirmez.

---

## 6. Motivasyon sistemi (Aşama 1)

> Araştırma notu: Duolingo verisine göre 7 günlük seriye ulaşan öğrencilerin ertesi gün devam etme olasılığı 2,4 kat daha yüksek. Seri dondurma hakkı, seri bozulduğunda bırakmayı azaltıyor. Ama motivasyonu yalnızca oyunlaştırmaya dayanan öğrencilerin bırakma oranı daha yüksek. Bu yüzden her ödül gerçek çalışmaya bağlıdır.

- **Seri:** Günün tamamlandığı ardışık gün sayısı.
- **Seri dondurma:** Her 7 günlük seride 1 hak kazanılır, en fazla 2 hak birikir. Bir gün kaçırılırsa hak otomatik kullanılır. O gün "donmuş" görünür, seri bozulmaz ama artmaz.
  - Seri ve haklar gün geçmişinden (tamamlanan günler) baştan hesaplanır: seri 7'nin katına ulaştığı gün +1 hak. Kaçırılan günde seri 0'dan büyükse ve hak varsa gün donar. Sonuç `study_days.frozen` ve `profiles.freezes_available`'a yazılır. Bugün henüz bitmediyse kaçırılmış sayılmaz.
- **XP:**

  | Eylem | XP |
  |---|---|
  | Yeni kelime öğrenme (grup sınavı sonunda) | 10 |
  | Tekrar kartı | 2 |
  | Sınavda doğru cevap | 3 |
  | Cümle (yapay zekâ doğru bulursa +5, Aşama 2) | 15 (+5) |
  | Günlük testten tam puan | +50 |
  | Günü tamamlama | +50 |
  | Günlük yazı (≥50 kelime) ya da IELTS Writing (Task 1 ≥150, Task 2 ≥250 kelime); ikisi ortak, günde bir kez | 30 |
  | Hata tekrarı: doğru cevap başına + bitirme (günde bir kez) | 3 + 20 |
  | Okuma: dakika başına (günde en fazla 60) | 1 |
  | Video: "Ne öğrendin?" kaydı (günde bir kez) | 20 |
  | Konuşma: günde toplam ≥ 2 dk (günde bir kez) | 30 |
  | AP: ilk cevabı doğru soru / cevaplanan kart (günde ilk kez) / AP görevi bitişi (bir kez), `docs/AP_SPEC.md` 8 | 3 / 2 / 20 |

- **Seviye:** XP eşikleri, seviye n için yaklaşık `100 · n^1.5` toplam XP.
- **Aktivite takvimi:** GitHub tarzı ısı haritası, son 12 ay. Renk koyuluğu o günün XP'sini gösterir. Donmuş günler farklı renkte.
- **Süre:** Ayrı süre ölçümü yoktur. Günün süresi, o günün cevap kayıtlarının (`review_logs`) zaman damgaları arasındaki boşlukların toplamıyla tahmin edilir; 5 dakikadan uzun aralar sayılmaz (`study_days.minutes`).
- **Rozetler:**
  - Seri: İlk gün, 7 / 30 / 100 / 365 gün
  - Kelime: 100 / 500 / 1.000 / 2.809 kelime; NGSL'nin %25 / 50 / 75 / 100'ü
  - Diğer: İlk tam puanlı günlük test, 50 cümle, İlk kitap (bir kitabın %98'ine ulaşmak, A3)
  - Kelime rozetleri çalışılıp öğrenilen kelimeleri sayar (`learning`/`review`; seviye tespitinde "Biliyorum" denenler sayılmaz). NGSL yüzdesi ise NGSL kelimelerinden (işlev kelimeleri hariç) çalışılanlarla seviye tespitinde bilinenleri birlikte sayar.
  - Kazanılan rozet küçük bir bildirimle gösterilir.
  - "İlk IELTS denemesi": kaydedilmiş ilk Writing ya da Speaking (Part 1/2/3) denemesi. Geriye dönük çalışır: Rozet eklenmeden önce kaydedilmiş denemeler de sayılır.
- **Haftalık rapor (Pazar):**
  - Öğrenilen kelime sayısı, hatırlama oranı, toplam süre, en zor 5 kelime
  - Uyarlamalı kelime sayısı önerisi (5.9)
  - Veri yedeği hatırlatması
  - Yapay zekâ açıksa 3 cümlelik kişisel yorum
- **Hedef göstergeleri:** Mevcut hızla (son 14 günde tanıtılan kelimelerin günlük ortalaması; veri yoksa günlük yeni kelime ayarı) tahmini NGSL bitiş tarihi. IELTS sınavına kalan gün sayacı (hedef tarih ayarlanabilir, varsayılan boş; tarih yoksa sayaç yerine "Tarih belirle" bağlantısı görünür ve /ielts'e gider).
- **Ton:** Suçlayıcı mesaj yok. Seri bozulunca "Yeniden başlamak en önemli adım" gibi bir mesaj gösterilir. Tek kullanıcılı uygulama olduğu için liderlik tablosu yok.

---

## 7. Aşama 2: Yapay zekâ özellikleri

### 7.1 Yapay zekâ katmanı (`src/lib/ai.ts`)
- `server-only`: Anahtar ve çağrılar yalnızca sunucuda çalışır.
- `GEMINI_MODELS` listesindeki modeller sırayla denenir. Hata, zaman aşımı (20 sn) ya da kota dolması durumunda sıradakine geçilir.
- Çıktılar zod şemalarıyla doğrulanır (`generateObject` / `Output.object`).
- Her çağrı `ai_usage` tablosuna yazılır (tarih, özellik, model, başarılı mı) ve günlük bütçe kontrol edilir.
- **Hata sebebi (2026-12-05):** Başarısız her denemede sebep (`ai_usage.reason`) ve HTTP kodu (`ai_usage.status_code`, varsa) yazılır; sunucu loguna anahtar ve istem metni içermeyen tek satır (`[ai] özellik model sebep kod`) basılır. Sebepler:
  - `quota`: 429 / RESOURCE_EXHAUSTED (Google kotası)
  - `busy`: 500/503 (model yoğun; aynı model 2 ve 5 sn sonra yeniden denenir)
  - `timeout`: zaman aşımı
  - `network`: bağlantı hatası (fetch failed, ECONNRESET, ENOTFOUND …)
  - `billing`: 403 ve Google "ücretsiz katman bu proje için kullanılamıyor / faturalandırma gerekli" diyor (2026-12-05)
  - `config`: 401/403/404 (geçersiz anahtar, izin yok, bulunamayan model)
  - `invalid_request`: 400 (kota dışı; istek ya da şema Google'a uymadı, INVALID_ARGUMENT / FAILED_PRECONDITION)
  - `invalid_output`: model şemaya uymayan cevap verdi
  - `error`: diğer
- **Google'ın kısa hata mesajı** (`ai_usage.error_message`, en fazla 300 karakter) başarısız denemede yazılır. Yazmadan önce API anahtarı, anahtar biçimindeki dizgiler (`AIza…`) ve e-posta adresleri silinir; istem ya da kullanıcı metni yazılmaz.
- **Kullanıcıya gösterilen sebep:** Zincirin bütün denemelerinden tek sebep çıkarılır: bütün modeller kota → "kota"; yoksa öncelik sırası faturalandırma → bağlantı → ayar → geçersiz istek → zaman aşımı → yoğun → bozuk cevap → bilinmeyen. Uygulama bütçesi doluysa "bütçe", ayar kapalıysa "kapalı". Bütün yapay zekâ ekranları aynı Türkçe metinleri kullanır (`tr.ai.fail`):
  - kota: "Google'ın günlük ücretsiz yapay zekâ kotası doldu. Her gün 11:00 civarı yenilenir."
  - bütçe: "Uygulamanın bugünkü yapay zekâ sınırı doldu, yarın tekrar dene."
  - yoğun: "Yapay zekâ modeli şu an çok yoğun. Birkaç dakika sonra tekrar dene."
  - zaman aşımı: "Yapay zekâ zamanında cevap vermedi. Biraz sonra tekrar dene."
  - bağlantı: "Yapay zekâya bağlanılamadı (bağlantı koptu). İnternetini kontrol edip tekrar dene."
  - faturalandırma (403 PERMISSION_DENIED, AI Studio'da proje "Restricted"): "Google bu yapay zekâ API projesini kısıtladı (ücretsiz kullanım kapalı). Yeni bir anahtar gelene kadar yapay zekâ çalışmaz; uygulamanın geri kalanı çalışır."
  - ayar: "Yapay zekâ ayarlarında sorun var (anahtar ya da model adı). Bu senin hatan değil; ayarların düzeltilmesi gerekiyor."
  - geçersiz istek: "Yapay zekâ bu isteği kabul etmedi (istek biçimi). Bu senin hatan değil; düzeltilmesi gerekiyor."
  - bozuk cevap: "Yapay zekâ anlaşılmayan bir cevap verdi. Tekrar dene."
  - bilinmeyen: "Yapay zekâ şu an çalışmadı. Biraz sonra tekrar dene."
  - Ekranın kendi ek cümlesi (ör. "belirsiz cevaplar yanlış sayıldı, itiraz edebilirsin", "yazın kaydedildi") bu metnin ardına eklenir.
- Bütün sistem talimatları `src/lib/prompts/` altında durur. Geri bildirim dili Türkçe, düzeltmeler İngilizcedir. Seviye ayarlardaki CEFR'e göre ayarlanır.
- Kullanıcı 18 yaşından küçük olabilir. İçerik yaşa uygun olur, uygunsuz istekler reddedilir.

### 7.2 Akıllı cevap kontrolü ve cümle kontrolü
- 5.6'daki "belirsiz" adımı ve 5.7'deki cümle kontrolü bu aşamada yapay zekâya bağlanır.
- **Cümle geri bildirimi:**
  - Kelime doğru anlamda kullanılmış mı?
  - Dilbilgisi hataları
  - Cümle doğal mı?
  - Düzeltilmiş hali ve kısa Türkçe açıklama
  - 1–5 arası puan
  - Arayüzde düzeltilmiş hal kelime düzeyinde fark görünümüyle (silinen kırmızı üstü çizili, eklenen yeşil) gösterilir.
  - "Doğru" = kelime doğru kullanılmış ve dilbilgisi hatası yok. Doğru bulunan her cümle +5 XP (bir kez).
  - Yaşa uygun olmayan cümle düzeltilmez; kibar bir notla başka cümle istenir.
  - Bulunan hatalar hata defterine (`error_log`, 7.4) yazılır; `sentences.ai_feedback` geri bildirimin tamamını da saklar. 7.4 öncesinde yalnızca `ai_feedback` içinde duran hatalar bir kez `error_log`'a aktarılmıştır.
- **Ortak kurallar:** Bütün yapay zekâ çağrıları tek giriş noktasından geçer (`src/lib/ai-task.ts`): ayar (`ai_enabled`) → günlük bütçe + `ai_usage` → model zinciri. Kullanıcı metni istemde sınırlanmış veri bloğunda durur, talimat sayılmaz. Girdi sınırları: toplu kontrolde en fazla 60 cevap, cevap başına 100 karakter; cümle kontrolünde istekte en fazla 20 cümle; günlük yazıda ve IELTS Writing yanıtında en fazla 10.000 karakter.
- **Kota güvenliği:** Otomasyon (`+e2e`) hesabı sahte mod dışında Gemini'yi hiç çağıramaz (`runAiTask` reddeder). Geliştirici araçlı e2e, sunucunun `next dev` olduğunu ve sahte modun etkin olduğunu `/api/dev/preflight` ile doğrulamadan başlamaz (production'da bu yol 404).
- **Ayarlar:** "Yapay zekâ özellikleri açık" anahtarı ve bugünkü kullanım sayacı ("X / AI_DAILY_LIMIT istek").
- **Testler:** Birim ve e2e testleri Gemini'yi çağırmaz. `AI_MOCK=ok|fail` (birim/betik) ya da yalnızca `next dev`'de `ef-ai-mock` çerezi (e2e) deterministik sahte cevap verir; production'da ikisi de yok sayılır.

### 7.3 Günlük ve serbest yazı
- **Rota:** `/journal` (editör + geçmiş yazılar), `/journal/[id]` (yazı ve geri bildirimi).
- **Editör:** Tarih (varsayılan bugünün çalışma günü), başlık, metin ve kelime sayacı. Taslak tarayıcıda (localStorage) saklanır; sayfa yenilense ya da kapansa da yazılan kaybolmaz, kayıttan sonra silinir. Günde birden çok yazı olabilir.
- "Konu öner" butonu yapay zekâdan (açıksa) ya da 100 konuluk hazır listeden (`src/lib/journal-topics.ts`) konu getirir.
- "Yapay zekâya gönder" anahtarı. Varsayılan ayarlardaki `journal_ai` (açık), yanında kişisel bilgi uyarısı olur. Kapalıysa metin yapay zekâya hiç gönderilmez (sunucu da denetler), yalnızca kaydedilir. Kaydedilmiş bir yazı sonradan da gönderilebilir.
- **Görev:** 50 kelime ve üstü bir yazı kaydedilince Bugün'deki "Günlük yazı" görevi tamamlanır, +30 XP (günde bir kez).
- **Geri bildirim:**
  - Düzeltilmiş metin, fark görünümüyle: Silinenler kırmızı, eklenenler yeşil.
  - Tek istekte gelir.
  - En önemli 3–5 hata ve Türkçe açıklamaları
  - Daha iyi kelime önerileri, mümkünse öğrendiğin kelimelerden
  - Metin 150 kelimeyi geçiyorsa IELTS'in dört yazma kriterine göre **tahmini** band. "Resmi değildir" etiketiyle gösterilir. Kriterler: Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy.
  - Hatalar hata defterine yazılır.

### 7.4 Hata defteri
- **Rota:** `/errors` (liste), `/errors/practice` (alıştırma).
- **Kaynaklar:** Cümleler, günlük, okuma özeti, video ("Ne öğrendin?"), IELTS yazma, konuşma, AP CSA (`ap_csa`; yalnızca kaynak olarak tanımlı, kullanımı AP-2, `docs/AP_SPEC.md` 7).
- **Alanlar:** Orijinal, düzeltilmiş, kategori, Türkçe kural, görülme sayısı, örnek cümle (hatanın geçtiği cümle ve düzeltilmişi). Kategoriler: article, tense, preposition, word choice, word order, spelling, agreement, other.
- **Aynı hata:** Kategori + orijinal + düzeltilmiş (küçük harf, baş/son boşluksuz) aynıysa yeni kayıt açılmaz, görülme sayısı artar ve son görülme güncellenir.
- **Liste:** Kategori filtresi (sayılarıyla), en sık görülen hatalar üstte.
- **"Hatalarımdan çalış":** En sık 3 hata kategorisinden 8 soruluk bir boşluk doldurma ya da düzeltme alıştırması üretilir (tek istek). Yapay zekâ kapalıysa ya da cevap vermezse kendi hatalı cümlelerini düzeltip yeniden yazarsın (en sık hatalardan 8 tane; daha azsa olduğu kadar). Cevap kontrolü: büyük harf, noktalama ve fazla boşluk önemsiz (hata yalnızca büyük harfse, ör. "i" → "I", harf duyarlı); boşluk doldurmada 5+ harfli cevapta tek harf farkı "neredeyse" (doğru sayılır), cümlede birebir. Yanlışta doğrusu ve fark görünümü gösterilir, "Aslında doğruydu" ile itiraz edilebilir. Alıştırmadaki yanlışlar hata defterine yeniden yazılmaz.
- Sonuç `quiz_attempts` (`kind='error_review'`) tablosuna yazılır. XP: doğru başına 3, bitirme +20 (günde bir kez).
- Bugün ekranında haftada 2 kez (Çarşamba, Cumartesi) isteğe bağlı "Hata tekrarı" görevi çıkar.

---

## 8. Aşama 3: Okuma ve keşif

### 8.1 Kitaplık ve okuyucu
- **Rotalar:** `/library` (kitaplık), `/read/[id]` (okuyucu). Okuyucu kodu (foliate-js, pdfjs-dist) yalnızca `/read/[id]`'de yüklenir.
- **Kitap ekleme:**
  - (a) Kendi EPUB ya da PDF dosyan. Supabase Storage'a yüklenir, en fazla 50 MB. Telifli içerik yalnızca kişisel kullanım için yüklenir.
    - Storage: özel `books` bucket'ı; yol `<user_id>/<book_id>.<epub|pdf>`; her kullanıcı yalnızca kendi klasörüne erişir; yalnızca EPUB/PDF, dosya başına 50 MB. Dosya tarayıcıdan doğrudan Storage'a yüklenir.
    - Kitaplıkta depolama göstergesi: sunucudaki kitapların toplam boyutu / 1 GB (`books.size_bytes`).
    - **"Sadece bu cihazda sakla":** Dosya yalnızca tarayıcıda (IndexedDB) durur, sunucuya yüklenmez, en fazla 200 MB; veritabanında yalnızca kayıt (`local_only`, ilerleme, kapsama) tutulur.
    - Yarım kalan yükleme (kayıt açıldı, dosya yüklenemedi) geri alınır; kalmışsa kitaplık açılışında temizlenir.
  - (b) Telifsiz kitap: Project Gutenberg ID'siyle içe aktarma. Bilgiler Gutendex API'sinden alınır; Gutendex yanıt vermezse Gutenberg'in kendi RDF kaydından (ayna `gutenberg.pglaf.org`). Yazar ve çevirmenlerin hepsi Türkiye'de de telifsiz olmalı (ölüm yılı bilinmeyen kitap içe aktarılmaz). Sunucu kitabı tek seferde indirir (EPUB, mümkünse resimsiz sürüm; gutenberg.org yanıt vermezse aynadan) ve Storage'a koyar. Standard Ebooks dosyaları da yüklenebilir.
- **Veri trafiği:** Supabase Free aylık 5 GB veri çıkışı. Storage'dan indirilen dosya tarayıcıda (IndexedDB) saklanır; kitap dosyası değişmedikçe (kitap id + boyut) yeniden indirilmez.
- **Silme:** Kitap silinince kaydı, okuma oturumları, Storage dosyası ve yerel kopyası silinir.
- **Kitap önerileri:** Seviyeye göre telifsiz kısa öyküler, masallar ve kısa romanlar; kaynak kodda sabit liste (`src/lib/books/suggestions.ts`), Gutenberg ID'leri Gutenberg RDF kayıtlarından doğrulanmış (`scripts/verify-book-suggestions.ts`). Türkiye'de de telifsiz olsun diye yalnızca 70 yıldan uzun süre önce ölmüş yazarlar (ölüm yılı + 70 < bu yıl). Listede seviye etiketi gösterilir; kapsama içe aktarıldıktan sonra hesaplanır.
- **Tahmini zorluk (kelime kapsaması):** Kitabın kelimelerinin (token, sıklık ağırlıklı) yüzde kaçını bildiğin: `known + learning + review` kelimelerin (lemma + alternatifler) ve çalışılmayan işlev kelimeleri (the, of, and…; bilinen sayılır). Kelimeler basit kurallarla köke indirilir (running → run, cities → city; birkaç düzensiz biçim). Sayılar ve özel adlar sayılmaz. Hesap tarayıcıda yapılır, `books.coverage`'a kaydedilir. "Tahmini" etiketiyle gösterilir; %95 ve üstü "sana uygun".
- **Okuyucu:**
  - Kaldığın yer kaydedilir (`books.progress`). Yazı boyutu ve koyu tema bütün kitaplar için ortaktır (`profiles.settings.reader_font_size`, `reader_theme`).
  - Telefonda tek elle: ekranın sol/sağ kenarına dokununca önceki/sonraki sayfa, altta büyük düğmeli araç çubuğu; masaüstünde ← / →.
  - **Kelimeye dokununca** alttan bir pencere açılır:
    - Anlam önce kendi kelime bankandan (kök ve orijinal biçimle eşleştirilir), yoksa önbellekten (`word_lookups`), o da yoksa yapay zekâdan: kelime + içinde geçtiği cümle tek istekte; bağlamdaki Türkçe anlam, kısa tanım ve cümlenin Türkçesi döner. Sonuç `word_lookups`'a yazılır; aynı kelime (kök) için bir daha istek atılmaz.
    - Günlük sözlük isteği üst sınırı 40 (`AI_DAILY_LIMIT` içinde sayılır, `ai_usage.feature='dictionary'`). Dolunca "yarın tekrar dene".
    - Telaffuz butonu.
    - **"Desteme ekle":** Elle kelime ekleme akışıyla kelime `source='book'` olarak eklenir; örnek cümlesi kitaptaki cümle, Türkçesi yapay zekâ çevirisi (varsa). Ertesi günün yeni kelimelerinde ilk sırada gelir (5.1). Kelime listede (NGSL/NAWL) zaten varsa ve henüz çalışılmadıysa öne alınır (`user_words.prioritized_at`), kitaptaki cümle `user_words.notes`'a yazılır. Seviye tespitinde "Biliyorum" denmiş (`known`) kelime yeni duruma döner ve aynı şekilde öne alınır. Öğrenme/tekrar aşamasındaysa ya da bugünün planındaysa "zaten destende" denir.
- **Okuma süresi:** Sekme görünürken ve son 60 saniyede etkileşim (dokunma, kaydırma, tuş, sayfa çevirme) varken sayılır. Dakikalar `reading_sessions`'a (gün + kitap başına bir satır) ve `books.minutes_read`'e yazılır.
  - Bugün ekranında "Okuma (15 dk)" görevi: o gün okunan dakika 15'e ulaşınca tamamlanır. Varsayılan isteğe bağlı; Ayarlar → Zorunlu görevler'den seçilebilir.
  - XP: okunan dakika başına 1, günde en fazla 60.
- **Bölüm sonu:** İsteğe bağlı "2–3 cümleyle özetle" (EPUB'da bölüm sonunda kart, araç çubuğunda her zaman "Özetle"). Yapay zekâ kontrol eder (tek istek; bölüm metni en fazla 8.000, özet en fazla 600 karakter): anlamaya uygun mu, Türkçe geri bildirim, düzeltilmiş hal (fark görünümüyle). Özet saklanmaz; bulunan hatalar hata defterine (`error_log`, `source='reading'`) yazılır.
- **Rozet:** "İlk kitap": bir kitabın %98'ine ilk ulaşınca.

### 8.2 Video ve konu kütüphanesi
- **Rota:** `/videos`. Kitaplık ekranının üstündeki "Kitaplar | Videolar" sekmesinden açılır; `/videos`'ta alt menüde Kitaplık seçili görünür.
- **Hazır liste** (`data/videos.json`): BBC Learning English (6 Minute English), TED-Ed, Harvard CS50, 3Blue1Brown, Kurzgesagt ve İngilizce yazılım/yapay zekâ kanalları. Her öğe: anahtar, başlık, kanal, sayfa adresi, gömülecek oynatma listesi (`PL…`; kanal için yüklemeler listesi `UU…`), seviye (CEFR) ve konu etiketleri. Listede yalnızca ağdan doğrulanmış gerçek kanal ve oynatma listeleri durur (`scripts/verify-videos.ts`; yalnızca liste değişince çalıştırılır). Liste seviye ve konu filtresiyle gösterilir (URL parametreleri).
- **Kendi bağlantın:** Yalnızca `youtube.com` (`www.`, `m.` dahil) ve `youtu.be` adresleri kabul edilir: video (`watch?v=`, `shorts/`, `live/`, `embed/`, `youtu.be/<id>`) ya da oynatma listesi (`playlist?list=`). Başka her adres reddedilir. Başlık YouTube oEmbed'den alınır (API anahtarı yok; yanıt yoksa kullanıcının yazdığı başlık ya da "YouTube videosu"). Testler sahte oEmbed kullanır (`OEMBED_MOCK=1` / yalnızca `next dev`'de `ef-oembed-mock` çerezi).
- **Oynatıcı:** Gömülü oynatıcı yalnızca `https://www.youtube-nocookie.com/embed/...` üzerinden açılır; adreste her zaman `playsinline=1` (iPhone'da tam ekrana atlamasın) ve `rel=0` olur. iframe `referrerpolicy="strict-origin-when-cross-origin"` taşır; referrer gitmezse YouTube "Error 153" verir. Bu yüzden sitenin genelinde `Referrer-Policy: no-referrer` kullanılmaz.
- **İzledikten sonra "Ne öğrendin?":** 2–3 İngilizce cümle (10–600 karakter). Kaydedilince Bugün'deki "Dinleme" görevi tamamlanır (en az 2 cümle ve 15 kelime), +20 XP (günde bir kez). Yazı `videos.summary`'ye kaydedilir. Yapay zekâ açıksa tek istekte kontrol edilir (video başlığı + yazı): içerik yorumu (Türkçe), düzeltilmiş hal (fark görünümüyle), en önemli 3 hata. Geri bildirim `videos.ai_feedback`'e, hatalar hata defterine (`source='video'`) yazılır. Yapay zekâ kapalıysa ya da hata verirse yazı yine kaydedilir, görev tamamlanır.
- **Videodan kelime ekleme:** Kelime (ve isteğe bağlı içinde geçtiği cümle) yazılır; anlam okuyucudaki sözlükle aynı yoldan bulunur (kelime bankası → `word_lookups` → yapay zekâ, günde en fazla 40 istek, 8.1). "Desteme ekle" okuyucudaki kuralların aynısıdır; tek fark yeni kelimenin `source='video'` olmasıdır.
- **Yapay zekâ konu önerileri:** "Konu öner" düğmesi hata defterine (en sık kategoriler ve örnekleri) ve zayıf becerilere (son 7 günün günlük test ortalaması, okuma ve dinleme miktarı, CEFR) göre "Bu hafta çalışman gereken 3 konu" üretir (tek istek).
  - Yapay zekâ yalnızca konu adı (Türkçe), İngilizce arama ifadesi ve kısa gerekçe döndürür. Şemada adres alanı yoktur; fazladan alan reddedilir.
  - Cevabın herhangi bir alanında adres benzeri bir şey (`http`, `www`, `youtu`, `://`, `.com` gibi) varsa cevap reddedilir. **Yapay zekâ video adresi uydurmaz.**
  - YouTube arama bağlantısını kod üretir: `https://www.youtube.com/results?search_query=<ifade>`.
  - Öneriler günde bir kez üretilir ve `video_topics`'e (gün başına bir satır) kaydedilir; aynı gün yeniden istek atılmaz. Yapay zekâ kapalıysa, cevap reddedilirse ya da hata verirse hata defterindeki en sık kategorilerden kodla 3 konu çıkarılır.

---

## 9. Aşama 4: IELTS ve konuşma

Bütün IELTS puanları **tahminidir**: Her bandın yanında "Tahmini, resmi değildir" etiketi durur. Resmi band açıklamaları kelimesi kelimesine kopyalanmaz; kriterler uygulamanın kendi cümleleriyle özetlenir.

### 9.1 IELTS ana ekranı ve Writing
- **Rotalar:** `/ielts` (ana ekran), `/ielts/write/task1` ve `/ielts/write/task2` (yazma), `/ielts/[id]` (deneme ve geri bildirimi).
- **Menü:** Alt menüde ayrı sekme yoktur. Çalış sayfasında "IELTS" grubu ve Ben'deki IELTS sayacı `/ielts`'e götürür; `/ielts/*`'da alt menüde Çalış seçili görünür.
- **Ana ekran:**
  - Sınav tarihi (`profiles.settings.ielts_target_date`, varsayılan boş) ve hedef band (`ielts_target_band`, 4.0–9.0, 0.5 adım, varsayılan boş). Tarih varsa kalan gün sayacı, yoksa "Tarih belirle".
  - Task 1 ve Task 2 başlatma düğmeleri.
  - Deneme geçmişi (tür, tarih, kelime sayısı, süre ve aşım, tahmini band ya da "Geri bildirim iste").
  - Zaman içinde tahmini band grafiği: Uygulamanın çizdiği SVG (grafik kütüphanesi yok); hedef band ayarlıysa kesikli çizgiyle gösterilir.
- **Task 1 (Academic):**
  - Yapay zekâ yalnızca **veri** üretir: grafik türü (bar, line, pie, table), başlık, eksen adları, birim, kategoriler ve seriler. Grafiği uygulama SVG olarak çizer.
  - Veri zod ile doğrulanır: fazla alan yok; 2–8 kategori, 1–4 seri; her seri kategori sayısı kadar sayı; sayılar sonlu, 0 ile 1.000.000.000 arası; `%` birimde değer en fazla 100; tekrarlı kategori yok; line en az 4 kategori; pie tek seri ve toplamı 98–102. Geçersizse bir kez yeniden üretilir; yine olmazsa (ya da yapay zekâ kapalıysa, kota yoksa) yerel bankadan (`data/ielts-task1.json`) hazır bir veri kullanılır.
  - Süre 20 dakika, en az 150 kelime.
- **Task 2:**
  - Yerel konu bankası `data/ielts-task2.json`: en az 30 özgün konu (opinion, discussion, problem-solution, advantages-disadvantages, two-part). Konular uygulama için yazılmıştır; Cambridge kitaplarından ya da sitelerden kopyalanmaz.
  - İsteğe bağlı "Yapay zekâ konu üretsin" düğmesi (tek istek); başarısızsa bankadan konu gelir.
  - Süre 40 dakika, en az 250 kelime.
- **Yazma ekranı:**
  - Zamanlayıcı süre dolunca yazmayı kilitlemez; "Süre aşıldı +X dk" gösterir. Süre yalnızca yazma sayfası açık ve görünürken ilerler. Geçen süre ve aşım kayda yazılır.
  - Kelime sayacı (IELTS'e yakın): Boşlukla ayrılan ve en az bir harf ya da rakam içeren her parça bir kelimedir. Tireli kelime (`well-known`), sayı (`2,500`, `25%`, `2010–2020`), kısaltma (`don't`, `e.g.`) birer kelime; tek başına tire ya da noktalama sayılmaz. Sunucu sayıyı yeniden hesaplar.
  - Taslak (konu, metin, geçen süre) birkaç saniyede bir ve sayfa gizlenince tarayıcıya (localStorage) kaydedilir; sayfa kapanıp açılınca kaldığın yerden devam edilir. Kayıttan sonra silinir.
  - Mobilde klavye açıkken zamanlayıcı ve sayaç görünür kalır.
- **Kayıt:** Metin her zaman kaydedilir (`ielts_attempts`). Asgari kelime sayısına ulaşan kayıt "Günlük yazı" görevini tamamlar ve +30 XP verir (Günlük yazı ile ortak, günde bir kez; süre aşımı XP'yi etkilemez).
- **Geri bildirim (tek istek):**
  - Dört kriter: Task Achievement (Task 1) / Task Response (Task 2), Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy.
  - Her kriter için 0,5 adımlı tahmini band, kısa Türkçe gerekçe ve bir somut iyileştirme önerisi.
  - **Görev bandı** kodla hesaplanır: Dört kriterin ortalaması en yakın 0,5'e **aşağı** yuvarlanır (6,75 → 6,5; 6,25 → 6,0). (Genel sınav puanındaki .25/.75 yukarı yuvarlama ayrıdır, Writing görev bandında kullanılmaz.)
  - Metnin tamamı yeniden yazılmaz: Yalnızca bir paragrafın geliştirilmiş hali fark görünümüyle gösterilir. Orijinal paragraf metinden kodla alınır.
  - Bulunan hatalar hata defterine (`source='ielts_writing'`) yazılır.
  - Yapay zekâ kapalıysa ya da kota yoksa metin yine kaydedilir; geri bildirim sonradan istenebilir.

### 9.2 Speaking
- **Rotalar:** `/ielts/speaking` (Part 1, 2, 3 ve 4/3/2 seçimi), `/ielts/speaking/part1|part2|part3`, `/ielts/speaking/432`.
- **Soru bankası** `data/ielts-speaking.json`: Uygulama için yazılmış özgün sorular (kitaplardan ya da sitelerden kopyalanmaz). En az 15 Part 1 seti (4 soru) ve en az 20 Part 2 kartı (konu, 3–4 madde, kartla ilgili 4 Part 3 sorusu). İsteğe bağlı "Yapay zekâ konu üretsin" düğmesi (tek istek); başarısızsa bankadan.
- **Part 1:** 4 kısa soru, her soru için ayrı kayıt (en fazla 60 sn, süre dolunca durur).
- **Part 2:** Konu kartı → 1 dk hazırlık (not alanı; notlar yalnızca denemeyle saklanır, yapay zekâya gitmez) → 2 dk konuşma. Süre dolunca kayıt otomatik durur; erken bitirilebilir.
- **Part 3:** Part 2 kartıyla ilgili 4 tartışma sorusu, soru başına en fazla 90 sn. Part 2 sonucundan aynı kartla Part 3'e geçilebilir.
- **Kayıt (MediaRecorder):** Tarayıcının desteklediği ilk biçim seçilir: `audio/webm;codecs=opus` (Chrome), `audio/mp4;codecs=mp4a.40.2`, `audio/mp4` (iPhone Safari), `audio/aac`. Hedef bit hızı 32 kbps. Kayıt aynı ekranda dinlenebilir.
  - Gemini'nin kabul ettiği ses türleri (ai.google.dev/gemini-api/docs/audio): wav, mp3, aiff, aac, ogg, flac, mpeg, m4a, opus, webm vb. `audio/mp4` listede yoktur. Sunucu türü eşler: `audio/webm*` → `audio/webm`; `audio/mp4*`, `audio/x-m4a` → `audio/m4a` (aynı MP4/AAC kapsayıcısı); `audio/aac`, `audio/ogg`, `audio/wav` aynen; başka tür reddedilir. Dönüştürme yapılmaz.
  - Mikrofon yalnızca güvenli bağlamda (HTTPS ya da localhost) çalışır. İzin reddedilirse, mikrofon yoksa ya da tarayıcı kaydı desteklemiyorsa Türkçe açıklama gösterilir (iPhone: Ayarlar → Safari → Mikrofon; Chrome: adres çubuğundaki site ayarları).
- **Ses dosyaları sunucuya kaydedilmez** (Storage 1 GB sınırı). Veritabanında yalnızca transkript ve geri bildirim durur (`ielts_attempts.audio_path` boş kalır). Ses cihazda, IndexedDB'de (ArrayBuffer) son 10 deneme için saklanır; daha eskisi silinir. Deneme sayfasında ses yalnızca kaydedildiği cihazda dinlenebilir.
- **Bilgi notu:** İlk ses değerlendirmesinden önce bir kez gösterilir: "Ses kaydın değerlendirme için Google Gemini'ye gönderilir. Ücretsiz katmanda gönderilen veriler Google tarafından ürün geliştirme için kullanılabilir ve incelenebilir. Konuşurken adını, adresini, okulunu ya da başka kişisel bilgileri söyleme." Onaylanınca `profiles.settings.speaking_ai_notice_at` kaydedilir, bir daha sorulmaz. Onay yoksa sunucu sesi göndermez.
- **Değerlendirme (tek istek):** Bölümün bütün kayıtları (Part 1'de 4, Part 2'de 1, Part 3'te 4) Gemini'ye inline gönderilir; istek gövdesi en fazla 4 MB (Vercel fonksiyon sınırı 4,5 MB; Gemini inline sınırı 20 MB). Her kaydın önüne "Recording N" etiketi konur ve kayıt başına ayrı transkript istenir (etiketsiz denemede model iki kaydı tek transkriptte birleştirdi). Dönen: her kaydın transkripti ve dört kriter (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation); her kriter için 0,5 adımlı tahmini band, Türkçe gerekçe ve bir öneri.
  - **Görev bandı** kodla hesaplanır: Dört kriterin ortalaması en yakın 0,5'e **aşağı** yuvarlanır (Writing ile aynı). Kaynak notu: ielts.org ("IELTS scoring in detail") Speaking puanının dört eşit ağırlıklı kriterin ortalaması olduğunu söyler; yayımlanmış tek yuvarlama kuralı genel band içindir (.25 → yukarı yarım, .75 → yukarı tam). Bölüm puanı için resmi bir yuvarlama kuralı yayımlanmadığından uygulama temkinli olarak aşağı yuvarlar.
  - "Tahmini, resmi değildir" etiketi taşır. Bulunan hatalar hata defterine (`source='speaking'`) yazılır.
  - Deneme her zaman kaydedilir. Yapay zekâ cevap vermezse geri bildirim sonradan istenebilir (ses bu cihazda duruyorsa).
- **Yapay zekâ kapalıysa ya da bütçe dolmuşsa:** Kayıt sırasında tarayıcının konuşma tanıması (Web Speech API, `en-US`) çalışır ve yalnızca transkript kaydedilir, band verilmez. Desteklemeyen tarayıcıda bu açıkça söylenir; kayıt yine dinlenebilir ve görev süresine sayılır.
- **Görev:** O gün kaydedilen Speaking ve 4/3/2 denemelerinin toplam konuşma süresi 2 dakikaya ulaşınca Bugün'deki "Konuşma" görevi tamamlanır, +30 XP (günde bir kez).

### 9.3 4/3/2 akıcılık egzersizi
- Aynı konu üç kez anlatılır: 4, 3 ve 2 dakikada; üç kayıt. Her turda süre dolunca kayıt durur. Konu Part 2 bankasından gelir ya da kendin yazarsın.
- Üç kayıt bitince **tek istekte** üç ses gönderilir: üç transkript ve kısa Türkçe karşılaştırma (band yok). Toplam boyut 4 MB'ı geçerse kayıtlar ayrı isteklerle gönderilir.
  - **Henüz kodda yok (2026-12-01 kararı: ertelendi).** Şu an 4 MB'ı geçen kayıtlarda "çok büyük" uyarısı çıkar, ses gönderilmez. 32 kbps'de 9 dakika ≈ 2,2 MB olduğu için sınır ancak tarayıcı hedef bit hızına uymazsa aşılır. Karar iPhone Safari elle denemesine (`docs/MANUAL_TESTS.md` 20.14b) göre verilecek: uyarı çıkarsa bölme yapılır.
- Dakika başına kelime ve tekrar eden kelime oranı (işlev kelimeleri dışında, tekrar eden kelime sayısı / toplam) kodla hesaplanıp üç tur yan yana karşılaştırılır.
- Yapay zekâ yoksa Web Speech transkripti kullanılır; o da yoksa yalnızca süreler gösterilir.
- Kayıt `ielts_attempts` (`kind='speaking_432'`).

### 9.4 Reading ve Listening alıştırmaları
- **Rotalar:** `/ielts/reading`, `/ielts/listening`; sonuç `/ielts/[id]`.
- **Reading:** Yapay zekâ (tek istek) 5 paragraflık (A–E) akademik bir metin (350–550 kelime) ve 10 soru üretir: 4 True/False/Not Given, 3 başlık eşleştirme (7 başlıklık liste), 3 boşluk doldurma (en fazla iki kelime, cevap metinde birebir geçer).
- **Listening:** Yapay zekâ (tek istek) iki konuşmacılı ya da tek kişilik bir konuşma metni (250–400 kelime) ve 8 soru üretir: 4 çoktan seçmeli (A/B/C), 4 boşluk doldurma (cevap metinde birebir geçer). Metin tarayıcının `speechSynthesis`'iyle İngilizce okunur (cümle cümle); metin cevaplar gönderilene kadar gizlidir, sonra gösterilir.
- Üretilen içerik kodla doğrulanır (soru sayıları, başlık ve seçenek geçerliliği, boşluk cevabının metinde geçmesi). Geçersizse bir kez yeniden üretilir; yine olmazsa ya da yapay zekâ kapalıysa yerel bankadan (`data/ielts-reading.json`, `data/ielts-listening.json`; özgün metinler) bir set gelir.
- **Cevapları kod kontrol eder:** Seçmeli sorularda birebir; boşluk doldurmada büyük harf, baş/son boşluk ve noktalama önemsiz, yazım birebir (IELTS'te yazım hatası yanlış sayılır), kelime sınırı aşılırsa yanlış. Sonuç puan olarak gösterilir (ör. 7/10), band verilmez.
- Cevaplar cevaplanmadan istemciye gönderilmez; deneme satırı üretimde açılır, sunucu kontrol eder.
- Her iki ekranda "Alıştırmadır, gerçek sınav değildir" etiketi ve resmi ücretsiz denemeler için British Council IELTS Ready bağlantısı bulunur.

### 9.5 Deneme sonuçları
- `/ielts` geçmişi bütün türleri gösterir. Band grafiği Writing ve Speaking tahmini bandlarını ayrı çizgilerle gösterir; Reading/Listening puanları geçmişte görünür.

---

## 10. Uygulama içi "Yöntemler" sayfası

Statik bir sayfa (`/methods`; metin `src/i18n/tr.ts` → `methods`, bu bölümle aynı tutulur). Çalış sayfasının "Rehber" grubundan açılır; alt menüde Çalış seçili görünür. Kısa, uygulanabilir kurallar:

**Kelime**
- Önce en sık kullanılan 3.000 kelime (NGSL), sonra akademik kelimeler (NAWL). Yazılı bir metnin %98'ini rahat anlamak için 8.000–9.000 kelime ailesi gerekiyor. Konuşulan metin için 6.000–7.000 yeterli.
- Kelimeyi tek başına değil, cümle içinde öğren. Hep örnek cümleyle çalış.
- Aralıklı tekrar, aynı gün defalarca tekrar etmekten daha kalıcı. Tekrarları atlama, yeni kelimeyi azalt.
- Tanımaktan çok hatırlamaya çalış. Yazılı sınavlar bu yüzden var.

**Dinleme ve okuma**
- Bol ve kolay girdi: Metnin büyük kısmını anlıyorsan bilmediğin kelimeleri bağlamdan öğrenirsin.
- Gölgeleme: Konuşmacıyı 1 saniye geriden sesli takip et. Özellikle dinlemeyi geliştirir.

**Konuşma**
- 4/3/2 tekniği: Aynı konuyu üç kez anlat, 4, 3 ve 2 dakikada. Araştırmalarda konuşma hızını artırdığı ve duraksamaları azalttığı görülmüş.
- Hata korkusuyla susma. Akıcılık önce gelir, doğruluk geri bildirimle düzelir.
- Projelerini, basketbolu ve robotiği İngilizce anlatan hazır anlatımlar oluştur.

**Yazma**
- Yaz → geri bildirim al → yeniden yaz. Asıl öğrenme yeniden yazarken olur.
- Kendi hata defterinden çalış. Aynı 5 hata çoğu zaman bütün puanı düşürür.

**IELTS taktikleri**
- Kriterleri ezberle. Writing'de 4 kriter var: Task Response (Task 1'de Task Achievement), Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy. Speaking'de de 4: Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation. Her geri bildirimi bu kriterlere göre oku.
- Writing Task 2, Task 1'den daha çok puan getirir. Sürenin 40 dakikasını Task 2'ye ayır.
- Speaking Part 1'de her cevabı 2–3 cümleye genişlet. Ezber cevap verme, sınav görevlileri bunu fark eder ve puan kırar.
- Reading'de "False" ile "Not Given" farkını iyi öğren. Her metne yaklaşık 20 dakika ayır.
- Listening'de sorulara önceden göz at. Yazım hataları cevabı yanlış yapar.

---

## 11. Veri modeli (Supabase / Postgres)

Bütün tablolarda `user_id uuid references auth.users` ve RLS açık. Yalnızca `words` paylaşılan kataloğu kullanıcıya bağlı değildir: Herkes okuyabilir; liste kelimelerini yalnızca service role yazar, kullanıcı yalnızca kendi elle, kitaptan ya da videodan eklediği (`source='manual'|'book'|'video'`) kelimeyi ekleyip düzenler.

| Tablo | Önemli kolonlar |
|---|---|
| `profiles` | `user_id` (PK), `settings jsonb`: `daily_new` (8), `group_size` (8), `shuffle_rounds` (true), `quiz_direction` (mixed), `required_tasks`, `min_sentences` (3), `desired_retention` (0.9), `review_cap` (150), `review_buttons` (two/four, two), `typed_review_every` (5; 0 = kapalı), `tts_accent`, `ai_enabled`, `journal_ai`, `ielts_target_date` (boş olabilir), `ielts_target_band` (boş olabilir), `speaking_ai_notice_at` (ses bilgi notu onayı, boş olabilir), `cefr`, `reader_font_size` (100, %), `reader_theme` (light/dark), `ap_daily_new` (5), `ap_review_cap` (50), `ap_daily_minutes` (45), `ap_registered_at` (AP kaydı yapıldı, boş olabilir); `freezes_available`, `placement_done_at` (eski: bitti/geçildi; artık okunmaz), `placement_page` (seviye tespitinde kaldığı sayfa), `placement_completed_at` (son sayfada bitirildi), `weekly_decision_week` (uyarlamalı öneriye karar verilen haftanın Pazartesi'si), `quick_check_snooze_until` (hızlı kontrol önerisinin ertelendiği son gün, 5.2a), `created_at` |
| `words` | `id`, `lemma`, `pos`, `tr_meanings text[]`, `en_alternatives text[]`, `en_definition`, `example_en`, `example_tr`, `source` (ngsl/nawl/book/video/manual), `rank`, `cefr`, `is_function_word bool`, `created_by` (manual/book/video ise kullanıcı); `(source, lemma, created_by)` tekil (nulls not distinct). Kullanıcı yalnızca kendi `manual`, `book` ve `video` kelimesini ekleyip düzenleyebilir |
| `user_words` | `id`, `user_id`, `word_id`, `status` (new/learning/review/known/suspended), FSRS alanları (`due`, `stability`, `difficulty`, `elapsed_days`, `scheduled_days`, `reps`, `lapses`, `state`, `last_review`), `introduced_on date`, `custom_tr text[]`, `accepted_answers_en text[]` (TR→EN itirazları), `accepted_answers_tr text[]` (EN→TR itirazları), `notes`, `prioritized_at` (okuyucudan öne alındı, 5.1), `known_reason` (too_easy/already_known/placement/quick_check, boş olabilir), `known_at`, `status_before_known` ("Çok kolay" geri alınınca dönülecek durum, 5.2b) |
| `review_logs` | `id`, `user_id`, `user_word_id`, `kind` (learn/review/group_quiz/daily_test/typed_review), `rating`, `direction`, `answer`, `result` (correct/almost/wrong), `ai_checked bool`, `created_at` |
| `study_days` | `user_id`, `study_date` (PK birlikte), `tasks jsonb` (her görevin durumu ve sayıları), `daily_test_score`, `xp`, `completed_at`, `frozen bool`, `minutes` |
| `quiz_attempts` | `id`, `user_id`, `kind` (group/daily/error_review), `study_date`, `items jsonb`, `score`, `created_at` |
| `sentences` | `id`, `user_id`, `word_id`, `text`, `ai_feedback jsonb`, `corrected`, `ok bool`, `created_at` |
| `badges` | `user_id`, `badge_key`, `earned_at` |
| `ai_usage` | `id`, `user_id`, `day`, `feature`, `model`, `ok bool`, `reason` (başarısızsa: quota/busy/timeout/network/billing/config/invalid_request/invalid_output/error), `status_code` (HTTP kodu, varsa), `error_message` (Google'ın kısa mesajı, anahtarsız), `created_at` |
| `error_log` (A2) | `id`, `user_id`, `source` (sentence/journal/reading/video/ielts_writing/speaking/ap_csa), `original`, `corrected`, `category`, `rule_tr`, `example`, `example_corrected`, `times_seen`, `first_seen`, `last_seen`, `norm_key` (üretilmiş; `(user_id, norm_key)` tekil). Yazma `log_errors` RPC'siyle |
| `journal_entries` (A2) | `id`, `user_id`, `entry_date`, `title`, `body`, `word_count`, `sent_to_ai`, `ai_feedback jsonb`, `created_at`, `updated_at` |
| `books` (A3) | `id`, `user_id`, `title`, `author`, `format` (epub/pdf), `storage_path` (yerel kitapta boş), `local_only bool`, `source` (upload/gutenberg), `gutenberg_id` (`(user_id, gutenberg_id)` tekil), `size_bytes`, `progress jsonb` (konum, yüzde), `minutes_read`, `coverage` (0–1), `coverage_at`, `finished_at` (%98), `created_at`, `updated_at` |
| `reading_sessions` (A3) | `id`, `user_id`, `book_id`, `study_date`, `minutes`, `updated_at`; `(user_id, book_id, study_date)` tekil |
| `word_lookups` (A3) | `user_id`, `lemma` (kök; PK birlikte), `data jsonb` (sözlük cevabı), `created_at` |
| `videos` (A3) | `id`, `user_id`, `source` (catalog/user), `catalog_key` (`(user_id, catalog_key)` tekil), `kind` (video/playlist), `youtube_id`, `list_id`, `title`, `url` (`(user_id, url)` tekil), `level` (CEFR), `tags text[]`, `watched_at`, `summary` ("Ne öğrendin?"), `ai_feedback jsonb`, `created_at`, `updated_at` |
| `video_topics` (A3) | `user_id`, `study_date` (PK birlikte), `topics jsonb` (konu, arama ifadesi, gerekçe), `origin` (ai/fallback), `created_at` |
| `ielts_attempts` (A4) | `id`, `user_id`, `kind` (writing_task1/writing_task2/speaking_part1/speaking_part2/speaking_part3/speaking_432/reading/listening), `study_date`, `prompt jsonb` (konu metni, Task 2 türü, Task 1 grafik verisi, köken ai/bank), `response`, `word_count`, `duration_seconds`, `time_limit_seconds`, `overtime_seconds`, `band_estimate` (tahmini görev bandı), `bands jsonb` (dört kriter), `feedback jsonb`, `sent_to_ai`, `audio_path` (kullanılmaz; ses sunucuya kaydedilmez, 9.2), `created_at`, `updated_at` |

| `ap_card_states` (AP) | `id`, `user_id`, `subject` (ap_csa), `card_id`, FSRS alanları, `introduced_on`; `(user_id, subject, card_id)` tekil (`docs/AP_SPEC.md` 10) |
| `ap_attempts` (AP) | `id`, `user_id`, `subject`, `mode` (practice/mistakes), `unit`, `topic`, `question_ids text[]`, `total`, `correct`, `started_at`, `finished_at` |
| `ap_answers` (AP) | `id`, `user_id`, `attempt_id`, `subject`, `question_id`, `unit`, `chosen`, `correct`, `created_at`; `(attempt_id, question_id)` tekil (yalnızca ilk cevap) |
| Almanca (DE) | `words.lang` ve `user_words.lang` (`en`/`de`, varsayılan `en`), `words.de jsonb` (Almanca dilbilgisi alanları), `quiz_attempts.lang`, `word_lookups.lang`, `profiles.de_placement_page`, `de_placement_completed_at`, `de_weekly_decision_week`, `de_attempts`, `de_answers`, `de_lesson_progress`; `error_log.source` + `german` (`docs/DE_SPEC.md` 12) |

Şema değişiklikleri `supabase/migrations/` altında SQL migration olarak tutulur.

---

## 12. Ekranlar ve gezinme

- **Mobil alt menü:** Bugün · Çalış · Kelimeler · Kitaplık (A3) · Ben. Masaüstünde aynı menü solda durur.
- **Rotalar:**
  - `/` Bugün
  - `/study/review` Tekrar
  - `/study/new` Grup çalışması
  - `/study/quiz/[id]` Sınav
  - `/study/daily-test` Günlük test
  - `/sentences` Cümleler
  - `/words` Kelime bankası, `/words/[id]` kelime detayı
  - `/placement` Seviye tespiti
  - `/me` İstatistik, takvim, rozetler, `/me/settings` Ayarlar
  - `/methods` Yöntemler (Çalış sekmesi)
  - `/about` Lisans ve atıflar
  - `/journal` Günlük yazı, `/journal/[id]` yazı ve geri bildirimi
  - `/errors` Hata defteri, `/errors/practice` Hatalarımdan çalış
  - `/library` Kitaplık, `/read/[id]` Okuyucu
  - `/videos` Videolar (Kitaplık sekmesi)
  - `/ielts` IELTS ana ekranı, `/ielts/write/task1|task2` yazma, `/ielts/speaking` (Part 1/2/3) ve `/ielts/speaking/432`, `/ielts/reading`, `/ielts/listening`, `/ielts/[id]` deneme (Çalış sekmesi)
  - `/ap` AP sınavları, `/ap/cards`, `/ap/practice`, `/ap/mistakes`, `/ap/resources` (Çalış sekmesi; bölüm 16, `docs/AP_SPEC.md`)
  - `/german` Almanca, `/german/learn`, `/german/review`, `/german/practice/[kind]`, `/german/more`, `/german/grammar`, `/german/grammar/[id]`, `/german/placement`, `/german/resources` (Çalış sekmesi; bölüm 17, `docs/DE_SPEC.md`)
- **Klavye kısayolları:**
  - Space: kartı çevir
  - 1: Bilemedim, 2: Bildim
  - ← / →: önceki / sonraki kart
  - Enter: cevabı gönder / sonraki soru
  - P: telaffuzu dinle
- **Tasarım:**
  - Sade ve odaklı, büyük kartlar, akıcı çevirme animasyonu.
  - Renk anlamları net: Yeşil = bildim, kırmızı = bilemedim, sarı = neredeyse.
  - Koyu mod ve Türkçe karakter desteği.
  - İlham kaynakları: Kalem projesi, Anki (sadelik), Duolingo (anında geri bildirim, kutlama), LingQ / Readlang (okuyucuda dokun-çevir). Hiçbir ürünün markası, logosu ya da maskotu kopyalanmaz.

---

## 13. Kalite ve güvenlik

- **Birim testleri (Vitest):**
  - Cevap kontrolü ve Türkçe/İngilizce normalizasyon
  - Damerau-Levenshtein
  - Grup döngüsü ve tur mantığı
  - FSRS sarmalayıcısı
  - `getStudyDate` (04:00 sınırı, İstanbul saati)
  - Seri ve dondurma hakkı
  - XP ve seviye hesapları
  - Uyarlamalı kelime sayısı kararı
- **Uçtan uca testler (Playwright):** Giriş, bir grubu çalışıp sınavı bitirme, günlük test, günü tamamlama.
- **Gizli anahtarlar:**
  - Yalnızca `.env.local` ve Vercel ortam değişkenlerinde durur. `.env*` dosyaları `.gitignore`'da.
  - Yapay zekâ anahtarı **asla** `NEXT_PUBLIC_` önekiyle tanımlanmaz.
  - `SUPABASE_SERVICE_ROLE_KEY` yalnızca yerelde, seed ve zenginleştirme betiklerinde kullanılır.
- **Yapay zekâ rotaları:** Oturum kontrolü, girdi uzunluğu sınırı, zod doğrulaması, günlük bütçe kontrolü.
- **Erişilebilirlik:** Her şey klavyeyle kullanılabilir, odak görünür, kontrast yeterli, `prefers-reduced-motion` desteklenir.
- **README (İngilizce, portföy için):** Ekran görüntüleri, mimari şeması, özellikler, nasıl çalıştırılır, lisanslar ve atıflar.

---

## 14. Ortam değişkenleri

| Değişken | Nerede | Açıklama |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yerel + Vercel | Supabase proje adresi |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yerel + Vercel | Supabase publishable/anon anahtarı (herkese açık olabilir, RLS korur) |
| `SUPABASE_SERVICE_ROLE_KEY` | yalnızca yerel | Seed ve zenginleştirme betikleri için. **Asla** Vercel'e ya da repoya konmaz |
| `SUPABASE_DB_PASSWORD` | yalnızca yerel, isteğe bağlı | Supabase veritabanı şifresi. Boşsa CLI (`db:push`) `supabase login` hesabının geçici giriş rolüyle bağlanır; varsayılan yol budur. **Asla** Vercel'e ya da repoya konmaz |
| `GOOGLE_GENERATIVE_AI_API_KEY` | yerel + Vercel | Gemini anahtarı, yalnızca sunucuda kullanılır |
| `GEMINI_MODELS` | yerel + Vercel | Virgülle ayrılmış model sırası. Önce Flash-Lite |
| `AI_DAILY_LIMIT` | yerel + Vercel | Varsayılan 150 |
| `AI_MOCK` | yalnızca yerel/test, isteğe bağlı | `ok` ya da `fail`: Gemini yerine sahte cevap (testler kota harcamasın). Production'da yok sayılır. Boş bırakılır |
| `OEMBED_MOCK`, `GUTENBERG_MOCK` | yalnızca yerel/test, isteğe bağlı | `1`: YouTube oEmbed / Gutenberg yerine sahte cevap (testler ağa çıkmasın). Production'da yok sayılır |
| `ALLOWED_EMAILS` | yerel + Vercel | Giriş yapabilecek e-postalar |
| `EMAIL_CODE_LOGIN` | yerel + Vercel | `true` ise 6 haneli e-posta koduyla giriş açılır (SMTP ve `{{ .Token }}` şablonu gerekir). Varsayılan kapalı |
| `E2E_EMAIL`, `E2E_PASSWORD` | yalnızca yerel, isteğe bağlı | Playwright testleri için test kullanıcısı. `E2E_PASSWORD` boşsa giriş gerektiren testler atlanır |
| `CRON_SECRET` | Vercel | Keepalive cron'unu korur |
| `APP_TIMEZONE` | yerel + Vercel | `Europe/Istanbul` |
| `DAY_START_HOUR` | yerel + Vercel | `4` |

---

## 15. Aşama 1 kabul kriterleri

Aşağıdakilerin hepsi telefonda ve bilgisayarda çalışıyorsa Aşama 1 bitmiş sayılır:

- [ ] Yalnızca izinli e-postayla giriş yapılabiliyor. Başka bir e-postayla giriş denendiğinde reddediliyor.
- [ ] Seviye tespiti ekranında işaretlenen kelimeler yeni kelime kuyruğuna girmiyor.
- [ ] Bugün ekranı dört görevi, seriyi ve ilerleme halkasını gösteriyor.
- [ ] 8 kelimelik grupta:
  - [ ] Kart çevrilebiliyor, döngü çalışıyor.
  - [ ] "Bildim" denen kelime sonraki turda gelmiyor.
  - [ ] Kelime kalmayınca soru çıkıyor. "Evet" grubu yeniden başlatıyor, "Hayır" sınava götürüyor.
- [ ] Grup sınavında cevap yazılıyor ve kontrol ediliyor. Doğru, neredeyse ve yanlış cevaplar ayrı gösteriliyor. Yanlışlar `Again` olarak işleniyor.
- [ ] Günlük test bütün gruplar bitince açılıyor ve puanı kaydediliyor.
- [ ] Ertesi gün tekrar kartları FSRS'e göre geliyor.
- [ ] En az 3 cümle kaydedilebiliyor.
- [ ] Bütün zorunlu görevler bitince gün tamamlanıyor: Kutlama gösteriliyor, seri artıyor, aktivite takviminde gün görünüyor.
- [ ] Bir gün kaçırıldığında dondurma hakkı otomatik kullanılıyor.
- [ ] Kelime bankasında arama, filtre, düzenleme ve dışa aktarma çalışıyor.
- [ ] Sayfa yenilendiğinde çalışma oturumu kaldığı yerden devam ediyor.
- [ ] `npm run lint`, `npm run typecheck` ve `npm test` sorunsuz geçiyor.
- [ ] Uygulama Vercel'de yayında ve telefonda ana ekrana eklenebiliyor.

---

## 16. AP sınavları

AP bölümünün kuralları `docs/AP_SPEC.md` dosyasında; kaynak kaydı `docs/AP_SOURCES.md` dosyasında. Bu bölüm yalnızca özet ve bağlantıdır; çelişki olursa AP_SPEC geçerlidir.

- İlk ders AP Computer Science A, sınav 12 Mayıs 2027. Yapı ders bağımsızdır; Calculus BC ve Physics C ileride eklenir.
- Yapay zekâ olmadan tam çalışır. İçerik yalnızca resmi College Board kaynaklarına (CED, Java Quick Reference) bağlı, özgün ve kodlu olanlar gerçek Java ile doğrulanmış olarak bankaya girer.
- Alt menüye sekme eklenmez. Çalış'ta "AP sınavları" grubu, Bugün'de isteğe bağlı "AP" görevi ve kayıt hatırlatma kartı bulunur.
- Kavram kartları FSRS ile, İngilizce kelimelerden ayrı kuyruk ve ayrı günlük sınırla çalışır.

---

## 17. Almanca

Almanca bölümünün kuralları `docs/DE_SPEC.md` dosyasında; kaynak ve lisans kaydı `docs/DE_SOURCES.md` dosyasında. Bu bölüm yalnızca özet ve bağlantıdır; çelişki olursa DE_SPEC geçerlidir.

- Hedef: A1 başından B2'ye, konuşma odaklı. Günde en az 15 dk; sınırlar ve hedefler ayarlanabilir.
- Yapay zekâ olmadan tam çalışır. Artikel, çoğul, çekim ve yardımcı fiil yalnızca açık lisanslı Wiktionary verisinden gelir ve `npm run de:verify` ile doğrulanır; doğrulanmayan öğe bankaya girmez.
- Çok dilli yapı: `words.lang` / `user_words.lang` (varsayılan `en`). İngilizce akışların hepsi dile göre ayrılır; sızıntı testle korunur.
- Alt menüye sekme eklenmez. Çalış'ta "Almanca" grubu, Kelimeler'de `EN | DE` seçici, Bugün'de "Almanca" görevi (varsayılan zorunlu, `de_required`).
- Almanca kelimeler FSRS ile, İngilizceden ayrı kuyruk ve ayrı günlük sınırla (5 yeni, 40 tekrar) çalışır.
