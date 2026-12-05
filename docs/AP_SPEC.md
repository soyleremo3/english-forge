# AP sınavları: şartname

Bu belge EnglishForge'un AP bölümünü tarif eder. Ana şartname `docs/SPEC.md`, bu belgeye bölüm 16'dan bağlanır. Kaynak kimlikleri (ör. `CB-CED`) `docs/AP_SOURCES.md` dosyasında tanımlıdır.

- **Hedef sınavlar:**
  - AP Computer Science A: 12 Mayıs 2027 (`CB-DATES`).
  - 2028: AP Calculus BC, AP Physics C: Mechanics; belki AP Statistics ve AP Physics C: Electricity and Magnetism.
- **Aşamalar:**
  - **AP-1:** altyapı, kavram kartları, çoktan seçmeli soru bankası, pratik, Yanlışlarım, plan, Bugün görevi, kaynaklar.
  - **AP-2:** FRQ, tam deneme sınavı, isteğe bağlı yapay zekâ katmanı.
- AP bölümü yapay zekâ olmadan eksiksiz çalışır.

---

## 1. Kanıt ve içerik kuralları

1. **Kaynak önceliği:**
   - College Board resmi belgeleri: CED, Clarifications and Corrections, Java Quick Reference, resmi FRQ sayfası, sınav takvimi.
   - Bunlarda yer almayan dil davranışları için Oracle Java belgeleri ve JLS.
   - Üçüncü taraf kaynaklar yalnızca yardımcıdır, tek başına hiçbir bilgiyi kanıtlamaz. Resmi kaynakla çelişirse resmi kaynak geçerlidir.
2. **Uydurma yok:** Kaynakta görülmeyen bilgi yazılmaz. Doğrulanamayan bilgi `DOĞRULANMADI` diye işaretlenir ve kullanıcıya sorulur.
3. **Güncellik:**
   - Yalnızca 2025-26 revizyonu ve sonrası geçerlidir: 4 ünite, 4 şık, kalıtım yok.
   - Eski yılların FRQ'ları yalnızca bağlantı olarak, "yeni biçimle tam uyumlu değil" notuyla gösterilir.
   - Resmi kaynaklar kendi aralarında çelişirse en günceli kullanılır ve kullanıcıya bildirilir.
4. **Kaynak bağı:**
   - Data dosyalarında her ünite, konu, hedef, ağırlık, sınav biçimi, süre, puan oranı ve tarih bir `source_id` taşır.
   - Her kart ve soru bir CED konusuna (ör. `2.8`), bir öğrenme hedefine (ör. `2.8.A`) ve bir kaynağa bağlanır.
   - Bağlanamayan içerik bankaya girmez; yükleyici reddeder, test kırılır.
5. **Kapsam:** Sorular ve kartlar yalnızca CED konularını, CED'in kapsadığı Java özelliklerini ve Java Quick Reference'taki öğeleri kullanır. CED'in kapsam dışı bıraktıkları (`CB-CED`, EXCLUSION STATEMENT) hiçbir soruda geçmez:
   - `long`, `short`, `byte`, `float`, `char` türleri. Bu yüzden `charAt` kullanılmaz; tek karakter `substring(i, i + 1)` ile alınır.
   - Sonucu sonsuz ya da NaN olan double ifadeleri; double ile sıfıra bölme.
   - Negatif bölünen ya da sıfır/negatif bölen ile `%` işlemi.
   - İfade içinde atama (`a = b = 4`, `a[i += 5]`).
   - Önek `++x`/`--x`; başka bir ifadenin içinde `x++` (ör. `arr[x++]`).
   - Klavyeden ya da kullanıcıdan girdi alma.
   - BigDecimal gibi özel ondalık türler.
   - Kalıtım tasarlama ve uygulama; `toString` ve `equals` metotlarını geçersiz kılma (override).
   - `String.equals` metodunu String olmayan bir nesneyle kullanma.
   - Aynı girdi kaynağında `nextLine` ile diğer Scanner metotlarını birlikte kullanma.
   - `split` içinde düzenli ifadelerin özel karakterleri.
   - Dikdörtgen olmayan 2D diziler.
   - Özyinelemeli kod yazmak. Özyinelemeli kodu izlemek kapsam içinde olduğu için sorulabilir.
   - Doğrusal ve ikili arama dışındaki arama algoritmaları; seçmeli, eklemeli ve birleştirmeli sıralama dışındaki sıralama algoritmaları.
6. **Doğrulama:**
   - Kod içeren her soru ve kartın cevabı gerçek Java (Temurin 21) ile çalıştırılarak doğrulanır (bölüm 9).
   - Kodsuz kavram sorularının cevabı CED ya da Java belgelerinde bir yere bağlanır (`verification.kind = "doc"`, `source_id`, `ref`).
   - Doğrulanamayan içerik bankaya girmez.
7. **Telif:**
   - College Board soruları, puanlama yönergeleri ve CED metni kopyalanmaz; yalnızca bağlantı verilir.
   - Bütün sorular özgündür. Resmi sorulara çok benzeyen sorular (aynı senaryo, aynı sınıf adları) yazılmaz.
   - Resmi FRQ sınıf adları yasak ad listesindedir (`data/ap/csa/course.json` → `forbidden_names`) ve bunu test denetler.
   - Öğrenme hedefleri kendi cümlelerimizle, Türkçe kısa özet olarak tutulur.
8. **Güncelleme:**
   - Her Eylül `docs/AP_SOURCES.md` içindeki kontrol listesi uygulanır.
   - Uygulamada (/ap ve /ap/resources) "Son doğrulama: <tarih>" görünür; tarih `course.json` → `last_verified` alanından gelir.
9. **Yapay zekâ katmanı (AP-2 ve sonrası) kuralları:**
   - Yalnızca repodaki doğrulanmış CED verisine (`course.json`) dayanır.
   - Kapsam dışı konu ya da Java özelliği üretmez.
   - Ürettiği kodlu sorular gösterilmeden önce gerçek Java ile doğrulanır; doğrulanamazsa gösterilmez.
   - Tahmini puanlar her yerde "tahmini, resmi değildir" etiketi taşır.
   - Bütün çağrılar `runAiTask` (`src/lib/ai-task.ts`) üzerinden yapılır; bütçe ve sahte mod kuralları geçerlidir.

---

## 2. Ders bağımsız yapı

```
data/ap/subjects.json            dersler: id, ad, durum (active | planned), sınav tarihi kaynağı
data/ap/csa/course.json          AP CSA: üniteler, konular, hedefler, ağırlıklar, pratikler, sınav biçimi, tarihler, last_verified, forbidden_names
data/ap/csa/cards.json           kavram kartları
data/ap/csa/mcq-u1..u4.json      çoktan seçmeli sorular (ünite başına bir dosya)
data/ap/csa/verification.json    Java doğrulama sonuçları (betik üretir, elle düzenlenmez)
```

- **Ders kimlikleri:** `ap_csa` (aktif), `ap_calc_bc` ve `ap_physics_c_mech` (planlı). Planlı dersler arayüzde görünmez.
- Kod ders kimliğine göre çalışır: tablo kolonu `subject`, rota `/ap?subject=…` (AP-1'de tek ders, varsayılan `ap_csa`).
- Matematik ve fizik dersleri için formül gösterimi gerekecek (KaTeX ya da benzeri). Kart ve soru metinleri o zaman formül alanı alabilecek biçimde tutulur (`text` + isteğe bağlı `code`; ileride `math`).
- **Doğrulama:** `src/lib/ap/content.ts` zod şemalarıyla bütün data dosyalarını doğrular. Bir kart ya da soru şu durumlarda yüklenmez:
  - topic, objective ya da source_id `course.json`'da yoksa;
  - verification eksikse;
  - kod içeren bir öğenin doğrulama kaydı yoksa ya da eşleşmiyorsa.

### `course.json` (AP CSA) özeti

| Alan | İçerik | Kaynak |
|---|---|---|
| `units` | 1 Using Objects and Methods (%15–25), 2 Selection and Iteration (%25–35), 3 Class Creation (%10–18), 4 Data Collections (%30–40) | CB-CED s.146 |
| `topics` | 1.1–1.15, 2.1–2.12, 3.1–3.9, 4.1–4.17 (İngilizce başlık + Türkçe kısa ad) | CB-CED s.17–18 |
| `objectives` | CED hedef kodları (ör. 1.1.A) + kendi cümlelerimizle Türkçe özet | CB-CED ünite bölümleri |
| `practices` | 1 Design Code (%2–10), 2 Develop Code (%22–38), 3 Analyze Code (%37–53), 4 Document Code and Computing Systems (%10–15), 5 Use Computers Responsibly (%2–10); beceriler 1.A–5.A | CB-CED s.14 |
| `exam` | toplam 3 saat; Bölüm I: 42 MCQ, 90 dk, %55, 4 şık; Bölüm II: 4 FRQ, 90 dk, %45 | CB-CED s.145–147, CB-EXAM |
| `exam.frq_types` | Methods and Control Structures (7 puan), Class Design (7), Data Analysis with ArrayList (5), 2D Array (6) | CB-CED s.145–147 |
| `exam.date` | 2027-05-12, Session 2 (öğleden sonra; yerel saat DOĞRULANMADI) | CB-DATES |
| `registration` | son tarih 2027-03-05T06:30+03:00, kartta gösterilen son gün 2027-03-04, ücret $279 | PROM-TR (kullanıcı beyanı) |
| `scope_exclusions` | bölüm 1 madde 5'teki liste | CB-CED |
| `last_verified` | 2026-12-05 | — |

Dört şık bilgisi CED'de açık bir cümle olarak geçmiyor. CED'deki örnek soruların hepsi A–D şıklı olduğu için kayıtta `örnekle doğrulandı` diye işaretlidir.

---

## 3. Menüde yeri

- Alt menüye yeni sekme eklenmez.
- Çalış (`/study`) sayfasına "AP sınavları" grubu eklenir: AP ana ekranı, Kavram kartları, Pratik, Yanlışlarım, Kaynaklar.
- `/ap` rotaları Çalış sekmesini seçili gösterir (`src/components/nav/nav-items.ts` → `SECTION_ALIASES`).
- Bugün ekranında isteğe bağlı "AP" görevi ve kayıt hatırlatma kartı bulunur (bölüm 8).

---

## 4. Kavram kartları

- **Kart alanları:**
  - `id`, `subject`, `unit`, `topic`, `objective`, `source_id`
  - `front`: İngilizce terim ya da kısa kod
  - `back`: Türkçe açıklama ve gerekirse kısa kod örneği
  - `code?`, `qr_item?` (Java Quick Reference öğesiyse öğenin imzası)
  - `verification`
- **Kapsam:** Java Quick Reference'taki 34 öğenin her biri için en az bir kart (test denetler), ayrıca kavram kartları. AP-1'de en az 80 kart.
- **Zamanlama:** mevcut FSRS sarmalayıcısıyla (`src/lib/fsrs.ts`, `firstReview` / `nextReview`); istenen tutma oranı kelimelerle aynı ayardan gelir.
- **Kuyruk ve sınırlar:** İngilizce kelimelerden ayrı bir kuyruk ve ayrı günlük sınırlar.
  - `ap_daily_new`: günlük yeni kart, varsayılan 5.
  - `ap_review_cap`: günlük tekrar üst sınırı, varsayılan 50.
  - Kuyruk `due < gün sonu` olan kartlardır.
- **Cevaplar:** "Bilemedim" ve "Bildim" (FSRS: `again` / `good`). İlk cevap kuralı kelime tekrarındaki gibidir: aynı gün ikinci cevap FSRS'i değiştirmez.
- **Sözlük:** Kart arka yüzündeki Türkçe/İngilizce açıklama `<TappableText>` ile sarılır. Kod blokları dokununca sözlük açmaz (`data-no-tap`).

---

## 5. Çoktan seçmeli soru bankası

### Soru alanları
- `id`, `subject`, `unit`, `topic`, `objective`, `skill` (ör. `3.A`), `difficulty` (1–3), `source_id`
- `stem`: İngilizce soru metni
- `code?`: kod bloğu
- `choices`: tam olarak 4 şık, A–D; her şık metin ya da kod
- `answer`: doğru şıkkın indeksi
- `explanation_tr`: Türkçe açıklama; neden doğru, yanlış şıklar neden yanlış
- `verification`: `java` (bölüm 9) ya da `doc` (`source_id` + `ref`)

### Dağılım (AP-1)
- En az 120 özgün soru, ağırlık aralıklarının orta noktasına göre dağılır: Ünite 1'de 24, Ünite 2'de 36, Ünite 3'te 17, Ünite 4'te 43.
- Beceri dağılımı CED pratik ağırlıklarına yakın tutulur: çoğunluk kod izleme (3.A–3.C); ayrıca 3.D (derlenmez / yanlış çalışır), 2.A–2.C (kodu tamamla), 4.A–4.B, 1.A–1.B ve 5.A.

### Pratik oturumu
- **Kapsam:** kullanıcı ünite ve isterse konu seçer.
- **Uzunluk:** 10, 15 ya da 20 soru.
- **Seçim:** ağırlıklı ve tohumlu; `weightedSample` / `seededRng` (`src/lib/study/weighting.ts`) kullanılır. Bir sorunun ağırlığı şöyle hesaplanır:
  - hiç cevaplanmamışsa 2;
  - son cevabı yanlışsa 3;
  - son 3 cevabı doğruysa 0,5;
  - diğer durumlarda 1.
  - Aynı oturumda bir soru tekrar gelmez.
- **Akış:**
  - Bir şık seçilir, "Kontrol et" ile cevap gösterilir.
  - Doğru şık yeşil, seçilen yanlış şık kırmızı görünür; Türkçe açıklama açılır.
  - İlk cevap kaydedilir (`ap_answers`).
- **Oturum sonu tekrar:** yanlış sorular en fazla 2 tur yeniden sorulur (`MAX_RETRY_ROUNDS`, `src/lib/study/quiz-retry.ts`). Tekrar turları puana ve ağırlığa girmez. Mantık AP'ye özel saf durum makinesinde (`src/lib/ap/session.ts`); kelime sınavının koduna dokunulmaz.
- **Oturum durumu:** Zustand + persist ile tutulur; sayfa yenilenince kaldığı yerden devam eder.
- **Kod blokları:**
  - Eşaralıklı yazı tipi, sözdizimi renklendirme (bağımlılıksız küçük Java tokenizer'ı, `src/lib/ap/java-highlight.ts`).
  - 360 px genişlikte blok kendi içinde yatay kayar, sayfa taşmaz.
  - Renkler tema değişkenlerinden gelir; koyu modda da okunur.
- **Sözlük:**
  - Kod bloklarında kapalıdır (`data-no-tap`).
  - Soru metni ve şıklar cevaptan önce `disabled` olur.
  - Cevaptan sonra açıklama metni dokunulabilirdir.

### Yanlışlarım (`/ap/mistakes`)
- **Liste:** son cevabı yanlış olan sorular, en yeni önce. Sonradan doğru cevaplanan soru listeden düşer. Tekrar turu cevapları sayılmaz.
- **Filtre:** ünite filtresi (URL parametresi `unit`).
- **"Yanlışlardan pratik başlat":** filtredeki yanlış sorulardan, en fazla 20 soruluk bir oturum açar (`/ap/practice?mode=mistakes&unit=…`).
- **Boş durum:** yanlış soru yoksa bunu söyleyen bir mesaj ve pratik bağlantısı gösterilir.

---

## 6. Plan ve /ap ana ekranı

- **Geri sayım:** bugünden (`getStudyDate`, `src/lib/time.ts`) 12 Mayıs 2027'ye kalan gün ve hafta sayısı.
- **Haftalık plan** (`src/lib/ap/plan.ts`, saf ve testli):
  - Son 4 hafta deneme haftasıdır. AP-2 gelene kadar bu haftalarda karışık pratik önerilir.
  - Kalan haftalar ünitelere ağırlık orta noktalarıyla orantılı bölünür (20 / 30 / 14 / 35). Sıra Ünite 1, 2, 3, 4'tür; her ünite en az 1 hafta alır.
  - Bu hafta hangi ünite olduğu ve önerilen günlük dakika gösterilir.
- **Günlük süre ayarı:** `ap_daily_minutes`, 15–90 arası, varsayılan 45. Plan bu süreyi kart ve soru hedefine çevirir: dakika başına yaklaşık 1 soru ya da 4 kart.
- **Ünite ilerlemesi:** her ünite için cevaplanan farklı soru sayısı / bankadaki soru sayısı ve son 20 cevaptaki doğruluk oranı.
- **Kayıt hatırlatma kartı:** bölüm 8.
- **"Son doğrulama: <tarih>"** satırı.
- **Sınav tarihi:** tarih ve saat yalnızca `course.json` → `exam` alanından okunur, koda gömülmez.

---

## 7. Hata defteri

- `error_log.source` değerlerine `ap_csa` eklenir (check constraint, `ERROR_SOURCES`).
- **AP-1:** yanlış MCQ'lar Yanlışlarım ve ağırlık yoluyla tekrar edilir. Hata defterine yazılmaz; hata defterinin yapısı dil hataları için (original/corrected) tasarlanmıştır.
- **AP-2:** FRQ ve isteğe bağlı yapay zekâ geri bildirimi geldiğinde Java hataları `ap_csa` kaynağıyla hata defterine yazılır. Kategori eşlemesi o aşamada tasarlanır.

---

## 8. Bugün ekranı ve XP

- **"AP" görevi:**
  - İsteğe bağlıdır; varsayılan olarak zorunlu görevlerde değildir.
  - Kullanıcı Ayarlar'da zorunlu yapabilir; kural `required_tasks`.
- **Görevin tamamlanması:**
  - En az 10 soruluk bir pratik oturumu (mod fark etmez) bitmiş olmalı.
  - O günün AP kart tekrarları bitmiş olmalı. Tekrar kartı yoksa pratik yeterlidir.
- **XP** (`src/lib/gamification.ts`):
  - İlk cevabı doğru olan her soru 3 XP verir (`apCorrect`).
  - Cevaplanan her kart 2 XP verir (`apCard`).
  - Görev bittiğinde bir kez 20 XP verilir (`apTaskFinish`).
  - Tekrar turları XP vermez.
- **Kayıt hatırlatma kartı:**
  - 4 Mart 2027 (dahil) sonuna kadar Bugün ve /ap ekranlarında görünür.
  - Kartta "Son gün: 4 Mart 2027", ücret ve Prometric bağlantısı yer alır. Asıl son tarih 5 Mart 2027 06:30 (Türkiye saati); bir gün önce gösterilir.
  - Kaynak notu: "Prometric sayfası; kayıt sırasında teyit et".
  - "Kaydoldum" düğmesi `settings.ap_registered_at` alanını doldurur ve kart kalkar.
- **Ayarlar** (`DEFAULT_SETTINGS`): `ap_daily_new` 5, `ap_review_cap` 50, `ap_daily_minutes` 45, `ap_registered_at` null.

---

## 9. Java doğrulaması

- **JDK:** Eclipse Temurin 21 (`JDK-TEMURIN`).
- **`npm run ap:verify`** (`scripts/ap-verify.ts`):
  1. Kod içeren her soru ve kartın `verification` alanı `kind: "java"` taşır:
     - `place`: gösterilen kodun yeri (`main` gövdesi, `Main` sınıfının gövdesi ya da üst düzey sınıflar); `segment` (çağıran kod) ve gizli `before`/`after` satırları `main`'e konur.
     - `mode: "output"`: kod çalıştırılır. `expect: "answer"` ise çıktı doğru şıkkın metniyle birebir aynı olmalı ve başka hiçbir şıkla aynı olmamalı; ya da açık `{ "stdout": … }`, `{ "exception": "Ad" }` (doğru şık istisnanın adını içermeli), `"compile_error"`.
     - `mode: "choices"`: her şık `template` içindeki `__CHOICE__` yerine konup ayrı çalıştırılır; beklenen sonucu (çıktı ya da derleme hatası) YALNIZCA doğru şık üretmelidir.
     - `files`: metin dosyası soruları için çalışma klasörüne yazılan dosyalar.
  2. Betik bütün işleri tek JVM'de (`scripts/ap-verify/Verifier.java`, `javax.tools` ile) ayrı ayrı derleyip ayrı sınıf yükleyicide, 5 sn zaman aşımıyla çalıştırır.
  3. Kartlarda `expect: "answer"` kullanılamaz; beklenen sonuç açıkça yazılır.
  4. Sonuçlar `data/ap/csa/verification.json` dosyasına yazılır: öğe kimliği, içerik özeti (SHA-256; soru, kod, şıklar, cevap ve harness), çıktı, sonuç, JDK sürümü ve tarih.
- **`npm test`** (JDK gerektirmez, `src/lib/ap/content.test.ts`):
  - Kod içeren her öğenin güncel içerik özeti `verification.json` dosyasında `pass` sonucuyla bulunmalıdır. İçerik değişip yeniden doğrulanmadıysa test kırılır.
  - `java` PATH'te varsa ayrı bir test grubu örnek öğeleri gerçekten çalıştırır; yoksa grup sebebi yazılarak atlanır.
- **Diğer testler:**
  - Yasak ad listesi: resmi FRQ sınıf adları ve kapsam dışı belirteçler (`char`, `long`, `float`, `++x`, `charAt` …) hiçbir soruda ve kodda geçmez.
  - Her topic ve objective `course.json` içinde bulunur.
  - Her soruda tam olarak 4 farklı şık vardır.
  - Doğru şıklar dengelidir: her harf (A–D) hem bütün bankada hem her ünitede %20–30 arasındadır. Açıklamalar şıkları harf ya da sıra ile değil içerikleriyle anar.
  - Ünite başına soru sayısı bölüm 5'teki dağılıma uyar.
  - Java Quick Reference'taki 34 öğenin her biri en az bir kartta geçer.

---

## 10. Veri modeli (AP-1 migration)

Bütün tablolarda `user_id uuid not null default auth.uid()` vardır ve RLS'te "sahibi" deseni uygulanır: `(select auth.uid()) = user_id`.

| Tablo | Kolonlar | Not |
|---|---|---|
| `ap_card_states` | id, user_id, subject, card_id, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review, created_at | `(user_id, subject, card_id)` tekil |
| `ap_attempts` | id, user_id, subject, mode (`practice` / `mistakes`), unit?, topic?, total, correct, started_at, finished_at? | pratik oturumu |
| `ap_answers` | id, user_id, attempt_id, subject, question_id, unit, chosen, correct, created_at | yalnızca ilk cevaplar; tekrar turları yazılmaz |

- `error_log_source_check` kısıtı `ap_csa` ile yeniden kurulur.
- Kayıt zamanları uygulamanın saatiyle (`now`) yazılır.
- "Verilerimi indir" (`src/lib/data-export.ts` → `USER_TABLES`) üç tabloyu da içerir.

---

## 11. Rotalar (AP-1)

- `/ap`: ana ekran (geri sayım, plan, ilerleme, kayıt kartı, son doğrulama)
- `/ap/cards`: kavram kartı tekrarı
- `/ap/practice`: pratik kurulumu ve oturumu (`?mode=mistakes&unit=…`)
- `/ap/mistakes`: Yanlışlarım
- `/ap/resources`: kaynaklar

### Kaynaklar sayfası
Her bağlantı "resmi" ya da "yardımcı" etiketi taşır.
- **Resmi:**
  - CED
  - Clarifications and Corrections
  - Java Quick Reference
  - Past Exam Questions (2023–2025 için "yeni biçimle tam uyumlu değil" notu)
  - AP Students sınav sayfası
  - AP Exam Dates
  - Türkiye kayıt broşürü
  - Prometric Türkiye
  - Bluebook test preview
- **Yardımcı:** CSAwesome2, notu: "erişim doğrulanmadı".

---

## 12. AP-2 tasarımı (şimdi uygulanmaz)

### FRQ
- **Türler** (`CB-CED`): Methods and Control Structures (A + B bölümleri; B String metotları gerektirir), Class Design, Data Analysis with ArrayList, 2D Array. Soruların hepsi özgün olur.
- **Sınav modu** (Bluebook'a benzer; `CB-CED` s.125, `CB-STU`):
  - Düz kod editörü; derleme, çalıştırma ya da geri bildirim yok.
  - 90 dakikalık süre, son 5 dakikada uyarı.
  - Java Quick Reference paneli.
  - Otomatik tamamlama yok.
  - Renklendirme ve otomatik girinti, kullanıcının Bluebook test preview gözlemine göre açılır ya da kapanır (şimdilik DOĞRULANMADI, kapalı).
- **Pratik modu:** yazılan kod gizli testlerle çalıştırılır.
- **Çalıştırma ortamı kararı AP-2 başında kullanıcıya bırakıldı.** Seçenekler `AP_SOURCES.md` → "Java çalıştırma seçenekleri":
  - CheerpJ: tarayıcıda çalışır, CDN'den yüklenip künye gösterilirse ücretsiz, javac desteği DOĞRULANMADI.
  - Kendi Judge0 ya da Piston sunucusu: ayrı barındırma gerekir.
  - Piston'un genel API'si: kapalı.
  - JDoodle API: ücretsiz kota belirsiz.
- **Puanlama:** kendi rubriğimiz (resmi yönergeler kopyalanmaz). Her zaman "tahmini" etiketi taşır.

### Tam deneme sınavı
- Bölüm I: 42 MCQ, 90 dk. Bölüm II: 4 FRQ, 90 dk. Oranlar %55 / %45 (`CB-CED`, `CB-EXAM`).
- **Tahmini 1–5:**
  - College Board resmi bir dönüşüm tablosu yayımlamaz (`CB-SCORE`).
  - Tahmin, iki bölümün oranlarla ağırlıklı yüzdesine uygulanan kendi eşiklerimizle yapılır.
  - Yöntem ve sınırları (resmi ölçeğin yıldan yıla değiştiği, FRQ'yu kendimizin puanladığı) sonuç ekranında yazılır.
  - Etiket: "Tahmini, resmi değildir".

### Yapay zekâ
Bölüm 1 madde 9'daki kurallarla.

---

## 13. Kabul (AP-1)

- [ ] `npm run ap:verify` bütün kodlu öğelerde geçiyor. `npm test` içerik, kapsam ve doğrulama testlerini geçiyor.
- [ ] En az 80 kart ve en az 120 soru var; bütün öğeler konuya, hedefe ve kaynağa bağlı.
- [ ] /ap geri sayımı, haftalık planı, ünite ilerlemesini, kayıt kartını ve son doğrulama tarihini gösteriyor.
- [ ] Kart tekrarı İngilizce kuyruğundan ayrı; günlük sınırlara uyuyor.
- [ ] 10–20 soruluk pratik oturumu çalışıyor: ağırlıklı seçim, açıklamalar, oturum sonu tekrar.
- [ ] Yanlışlarım: liste, ünite filtresi ve yalnızca yanlışlardan pratik çalışıyor.
- [ ] Kod bloklarında dokununca sözlük açılmıyor, açıklamalarda açılıyor. 360 px genişlikte sayfa taşmıyor.
- [ ] Bugün'de isteğe bağlı AP görevi kurala göre tamamlanıyor ve XP veriyor. "Kaydoldum" kartı kaldırıyor.
- [ ] "Verilerimi indir" AP tablolarını içeriyor.
