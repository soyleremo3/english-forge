# AP kaynak kaydı

AP bölümündeki her veri bu dosyadaki bir kaynak kimliğine (`source_id`) bağlanır. Kurallar `docs/AP_SPEC.md` bölüm 1'de.

- **Kaynak önceliği:**
  1. College Board resmi belgeleri.
  2. Oracle Java belgeleri ve Java Language Specification (JLS).
  3. Üçüncü taraf kaynaklar yalnızca yardımcıdır.
- **Durum değerleri:**
  - `doğrulandı`: sayfa ya da belge okundu, bilgi orada görüldü.
  - `örnekle doğrulandı`: açık bir cümle yok, ama belgedeki örneklerin hepsi bunu gösteriyor.
  - `kullanıcı beyanı`: Claude kaynağa erişemedi, bilgiyi kullanıcı verdi.
  - `DOĞRULANMADI`: hiçbir kaynakta görülmedi; içerikte kullanılmaz ya da açıkça işaretlenir.
- **Telif:** College Board belgeleri © College Board. Repoya kopyalanmaz, yalnızca bağlantı verilir. Bilgiler kendi cümlelerimizle özetlenir.

**Son doğrulama:** 2026-12-05

## Kaynaklar

### CB-CED: AP Computer Science A Course and Exam Description
- **Adres:** https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-course-and-exam-description.pdf
- **Sürüm:** kapakta "Effective Fall 2025", alt bilgide "V.1, © 2025 College Board", 194 sayfa. Erişim: 2026-12-05.
- **Buradan alınanlar:**
  - Ünite ve konu listesi, öğrenme hedefleri (ör. 1.1.A), temel bilgi maddeleri, kapsam dışı bilgiler (EXCLUSION STATEMENT). Kaynak: s.17–18 Course at a Glance ve ünite bölümleri.
  - Ünite ağırlıkları (s.146).
  - Sınav biçimi (s.145–147).
  - Hesaplamalı düşünme pratikleri ve becerileri (s.14).
  - FRQ'ların derlemeyen bir kod editörüne yazıldığı bilgisi (s.125).
  - Örnek MCQ'ların dört şıklı (A–D) olduğu (s.149 ve sonrası).
- **Durum:** doğrulandı.

### CB-CLAR: AP Computer Science A Clarifications and Corrections
- **Adres:** https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-course-and-exam-description-clarification.pdf
- **Sürüm:** belgede tarih yok. Dosya bilgisinde "2026, v2", oluşturma 2026-01-19, değişiklik 2026-01-29. Erişim: 2026-12-05.
- **Buradan alınanlar:**
  - Ağustos 2025 düzeltmesi yalnızca "About AP" ön sözünde.
  - 2026 yazında link ve Progress Check metin düzeltmeleri bekleniyor.
  - İçerik ya da Java kuralı düzeltmesi yok.
- **Durum:** doğrulandı.

### CB-JQR: AP Computer Science A Java Quick Reference
- **Adres:** https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-java-quick-reference.pdf
- **Sürüm:** © 2025 College Board, 3 sayfa. Erişim: 2026-12-05.
- **Buradan alınanlar:** sınavda kullanılabilecek Java kütüphane öğeleri, toplam 34 öğe:
  - String: kurucu, `length`, iki `substring`, `indexOf`, `equals`, `compareTo`, `split`
  - Integer: `MIN_VALUE`, `MAX_VALUE`, `parseInt`
  - Double: `parseDouble`
  - Math: iki `abs`, `pow`, `sqrt`, `random`
  - ArrayList: `size`, iki `add`, `get`, `set`, `remove`
  - File: kurucu
  - Scanner: kurucu, `nextInt`, `nextDouble`, `nextBoolean`, `nextLine`, `next`, `hasNext`, `close`
  - Object: `equals`, `toString`
- **Durum:** doğrulandı (belgenin tamamı okundu).

### CB-REF: Reference Information (AP Central)
- **Adres:** https://apcentral.collegeboard.org/exam-administration-ordering-scores/administering-exams/subject-specific/reference-information
- **Buradan alınanlar:** Java Quick Reference'ın Bluebook'ta dijital olarak bulunduğu.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-EXAM: AP Computer Science A Exam (AP Central)
- **Adres:** https://apcentral.collegeboard.org/courses/ap-computer-science-a/exam
- **Buradan alınanlar:**
  - Sınav süresi, bölümler ve puan oranları.
  - Sınavın tamamen dijital (Bluebook) olduğu.
  - 12 Mayıs 2027 tarihi.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-STU: AP Computer Science A Exam (AP Students)
- **Adres:** https://apstudents.collegeboard.org/courses/ap-computer-science-a/assessment
- **Buradan alınanlar:** sınav biçimi; FRQ ve MCQ yanıtlarının Bluebook'ta verildiği ve sürenin sonunda otomatik gönderildiği.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-DATES: AP Exam Dates
- **Adres:** https://apstudents.collegeboard.org/exam-dates
- **Buradan alınanlar:**
  - AP Computer Science A, 12 Mayıs 2027 Çarşamba, Session 2. Session 2 genellikle öğleden sonradır.
  - Yerel saat Prometric'e bağlıdır: DOĞRULANMADI.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-TIMELINE: AP School Year Timeline 2026-27
- **Adres:** https://apcentral.collegeboard.org/about-ap/school-year-timeline
- **Buradan alınanlar:**
  - Okul sipariş tarihleri: son sipariş 13 Kasım 2026; bahar siparişi ve değişiklikler 12 Mart 2027.
  - Sınav haftaları: 3–7 ve 10–14 Mayıs 2027.
  - Puanların açıklanması: Temmuz 2027.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-TR: Register for AP Exams in Türkiye
- **Adres:** https://apcentral.collegeboard.org/media/pdf/register-for-ap-exams-in-turkey.pdf
- **Sürüm:** © 2026.
- **Buradan alınanlar:**
  - Sınav İstanbul'da Prometric'te yapılıyor.
  - İlk kayıt dönemi 19 Eylül – 6 Kasım 2026; geç kayıt ücretli.
  - AP Computer Science A sunulan sınavlar arasında.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### PROM-TR: Prometric, College Board AP Türkiye
- **Adres:** https://www.prometric.com/exams/cbaptr
- **Buradan alınanlar:**
  - 2. kayıt dönemi 18 Kasım 2026'da açılıyor.
  - Son tarih 5 Mart 2027, 11:30 (UTC+8); Türkiye saatiyle 06:30.
  - Ücret 279 dolar.
- **Durum:** kullanıcı beyanı. Claude'un erişimi 2026-12-05'te HTTP 403 ile reddedildi. Kullanıcı kayıt sırasında teyit edecek.

### CB-AROUND: AP Around the World
- **Adres:** https://apstudents.collegeboard.org/ap-around-the-world
- **Buradan alınanlar:** Türkiye'deki yetkili sınav merkezinin Prometric olduğu.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-SCORE: How Are AP Exams Scored
- **Adres:** https://apstudents.collegeboard.org/help-center/how-are-ap-exams-scored
- **Buradan alınanlar:**
  - MCQ'da doğru sayısı esas alınır, yanlış cevap puan düşürmez.
  - MCQ ve FRQ puanları bileşik puanda birleşir ve istatistiksel yöntemle 1–5 ölçeğine çevrilir.
  - Resmi bir dönüşüm tablosu yayımlanmıyor.
- **Durum:** doğrulandı. Erişim: 2026-12-05.

### CB-PAST: AP Computer Science A Past Exam Questions
- **Adres:** https://apcentral.collegeboard.org/courses/ap-computer-science-a/exam/past-exam-questions
- **Buradan alınanlar:**
  - 2026 FRQ'ları ve puanlama yönergeleri yayımlandı; bu yıl yeni biçimin ilk sınavı.
  - 2023–2025 materyalleri için College Board'un kendi uyarısı: güncel sınavla tam uyumlu değil.
- **Durum:** doğrulandı. Erişim: 2026-12-05.
- **Not:** 2026 FRQ'larındaki sınıf adları (Account, Bottle, CourseRecord, Attendance, Space, GameBoard) bankadaki sorularda kullanılmaz; bunu testler denetler.

### CB-BLUEBOOK: Bluebook test preview
- **Adres:** https://bluebook.collegeboard.org/students/practice
- **Buradan alınanlar:** Bluebook uygulamasında deneme önizlemesi bulunduğu.
- **Durum:** doğrulandı. Erişim: 2026-12-05.
- **Açık soru:** Editörde sözdizimi renklendirme ve otomatik girinti olup olmadığı DOĞRULANMADI. Kullanıcı test preview'da inceleyip bildirecek. Kaynak o zaman "Bluebook test preview, kullanıcı gözlemi, <tarih>" olarak eklenecek.

### ORACLE-API: Java SE 21 API belgeleri
- **Adres:** https://docs.oracle.com/en/java/javase/21/docs/api/
- **Buradan alınanlar:** Quick Reference'taki metotların davranışı, ör. `substring` aralığı, `indexOf` bulamazsa -1 döndürmesi, `remove` sonrası öğelerin kayması.
- **Durum:** bağlantı kaydı. Her kart kendi `ref` alanında ilgili sınıf sayfasını gösterir.

### JLS-21: The Java Language Specification, Java SE 21
- **Adres:** https://docs.oracle.com/javase/specs/jls/se21/html/index.html
- **Buradan alınanlar:** dil davranışları: tamsayı bölmesi ve kalan (§15.17), kısa devre `&&`/`||` (§15.23, §15.24), daraltan dönüşüm ve tür dönüştürme (§5.1.3, §15.16), dize birleştirme (§15.18.1), bileşik atama (§15.26.2), taşma (§4.2.2).
- **Durum:** bağlantı kaydı.

### JDK-TEMURIN: Eclipse Temurin 21 JDK
- **Adres:** https://adoptium.net/temurin/releases/?version=21
- **Buradan alınanlar:** kodlu soruları çalıştırarak doğrulayan JDK. Sürüm `data/ap/csa/verification.json` dosyasında yazılır.
- **Durum:** kurulumda kaydedilir.

### AUX-CSAWESOME2: CSAwesome2 (Runestone Academy), YARDIMCI
- **Adres:** https://runestone.academy/ns/books/published/csawesome2/
- **Buradan alınanlar:** hiçbir bilgi; yalnızca kaynaklar sayfasında "yardımcı" etiketiyle bağlantı olarak verilir.
- **Durum:** DOĞRULANMADI. Site 2026-12-05'te 403 döndü; lisans ve "2025-26 revizyonuna uygun" ifadesi yalnızca arama özetinde görüldü.

## Java çalıştırma seçenekleri (AP-2 kararı için; erişim 2026-12-05)

### RUN-CHEERPJ
- **Adres:** https://cheerpj.com/licensing/
- **Durum:** doğrulandı.
- **Bulgular:**
  - Community katmanı kişisel ve eğitim amaçlı kullanımda ücretsiz.
  - Yayımlanan uygulamalar da CheerpJ CDN'inden yüklenirse ve "Built with CheerpJ" yazısı gösterilirse ücretsiz.
  - Kendi sunucunda barındırmak ticari anlaşma gerektirir.
  - Tarayıcıda javac desteği: DOĞRULANMADI.

### RUN-TEAVM
- **Adres:** https://github.com/konsoletyper/teavm
- **Durum:** doğrulandı.
- **Bulgular:** Apache 2.0 lisanslı. Derlenmiş bytecode'u JS/Wasm'a çevirir; tarayıcıda javac yok.

### RUN-PISTON
- **Adres:** https://github.com/engineer-man/piston
- **Durum:** doğrulandı.
- **Bulgular:**
  - Herkese açık API 15 Şubat 2026'dan beri serbest değil; jeton yalnızca seçilmiş eğitim projelerine veriliyor.
  - MIT lisanslı, kendi sunucunda çalıştırılabilir.

### RUN-JUDGE0
- **Adres:** https://github.com/judge0/judge0
- **Durum:** doğrulandı.
- **Bulgular:**
  - GPL-3.0 lisanslı.
  - Önerilen yollar RapidAPI (hesap gerekir) ya da kendi sunucun.
  - RapidAPI ücretsiz kotası: DOĞRULANMADI.

### RUN-JDOODLE
- **Adres:** https://www.jdoodle.com/pricing
- **Durum:** kısmen doğrulandı.
- **Bulgular:**
  - Ücretsiz IDE planı günde 1.000 çalıştırma veriyor.
  - Compiler API ayrı bir abonelik; ücretsiz kotası: DOĞRULANMADI.

### RUN-WANDBOX
- **Adres:** https://github.com/melpon/wandbox
- **Durum:** doğrulandı.
- **Bulgular:**
  - Boost lisanslı, API'si var, hizmet garantisi (SLA) yok.
  - Java desteği: DOĞRULANMADI.

## Her yıl Eylül'de kontrol edilecekler

1. **CED:** sayfa ve PDF'te yeni bir sürüm var mı (kapak, "V." numarası)? Varsa üniteleri, konuları, hedefleri, kapsam dışı maddeleri ve ağırlıkları `data/ap/csa/course.json` ile karşılaştır.
2. **Clarifications and Corrections:** yeni madde var mı? İçerik ya da Java düzeltmesi varsa ilgili kartları ve soruları güncelle.
3. **Java Quick Reference:** metot listesi değişti mi? Kartlardaki 34 öğe testi buna göre güncellenir.
4. **Sınav tarihi ve saati:** AP Exam Dates sayfasında yeni yılın tarihi; `course.json` içindeki `exam` alanı.
5. **Sınav biçimi:** soru sayıları, süreler, oranlar, FRQ türleri (AP Central exam sayfası, CED).
6. **Yeni resmi FRQ'lar:** past exam questions sayfasına eklenen yıl, bağlantı listesine eklenir. Sınıf adları yasak ad listesine eklenir.
7. **Kayıt:** Prometric Türkiye kayıt dönemleri, son tarihler ve ücret; Türkiye kayıt broşürünün yeni sürümü.
8. **Bluebook:** test preview'da editör özellikleri değişti mi?
9. **Ölçek:** College Board resmi bir dönüşüm tablosu yayımladı mı? (Şu an yok.)
10. Bu kontrollerden sonra `course.json` içindeki `last_verified` alanı ve bu dosyanın başındaki "Son doğrulama" tarihi güncellenir. Uygulama bu tarihi gösterir.
