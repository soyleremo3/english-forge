# Almanca: şartname

Bu belge EnglishForge'un Almanca bölümünü tarif eder. Ana şartname `docs/SPEC.md`, bu belgeye bölüm 17'den bağlanır. Kaynak kimlikleri (ör. `KAIKKI-EN-DE`) `docs/DE_SOURCES.md` dosyasında tanımlıdır. Çelişki olursa bu belge geçerlidir.

- **Kullanıcı:** A1 başı (selamlaşma, birkaç kelime). Uzun vadeli hedef B2: Almanya'da okursa insanlarla konuşabilmek; belki Almanca ya da İngilizce+Almanca bölüm. Şimdilik sınav (Goethe) hedefi yok.
- **Süre:** günde en az 15 dk; bazı günler daha fazla. 2028'de IELTS ve AP'ler bitince süre artar. Bütün sınırlar ve hedefler ayarlanabilir.
- **Yapay zekâ yok:** Almanca bölümü yapay zekâ olmadan eksiksiz çalışır.
- **Aşamalar:** DE-0 belgeler · DE-1 çok dilli şema · DE-2 veri hattı ve kelime bankası · DE-3 çekirdek çalışma · DE-4 alıştırmalar ve plan · DE-5 dilbilgisi dersleri, seviye tespiti, kaynaklar · DE-6 uçtan uca testler.

---

## 1. Kanıt ve içerik kuralları

1. **Kaynak önceliği:**
   1. Avrupa Konseyi CEFR belgeleri (ve resmi AB yansısı Europass), Goethe-Institut ve Deutsche Welle'nin resmi sayfaları: seviye tanımları, seviye başına saat tahminleri, ücretsiz kurslar.
   2. Dilbilgisi verisi için açık lisanslı Wiktionary verisi (kaikki.org / wiktextract çıkarımları). Duden'in herkese açık sayfaları yalnızca kontrol amaçlıdır, kopyalanmaz.
   3. Kelime sıklığı için açık lisanslı derlem listeleri; lisans doğrulanmadan kullanılmaz.
2. **Uydurma yok:**
   - Artikel, çoğul, fiil çekimi, Präteritum, Partizip II ve Perfekt yardımcı fiili ASLA tahminle yazılmaz; kaynaktan alınır.
   - Kaynaklar çelişirse ya da bilgi bulunamazsa öğe `DOĞRULANMADI` işaretlenir ve bankaya girmez.
   - Claude'un bilgisi kaynakla çelişirse kaynak kazanır. Resmi kaynaklar çelişirse en günceli kullanılır ve kullanıcıya bildirilir.
3. **Telif:**
   - Goethe-Zertifikat kelime listeleri, ders kitapları ve DW metinleri kopyalanmaz; yalnızca bağlantı verilir.
   - Örnek cümleler ve dilbilgisi açıklamaları özgündür.
   - Her veri kaynağının lisansı `docs/DE_SOURCES.md` dosyasına yazılır. CC BY-SA kaynakların atfı uygulamada (Lisans ve atıflar) ve README'de görünür.
4. **Türkçe anlamlar:**
   - Önce kaynaktaki Türkçe karşılık (Almanca Wiktionary "Übersetzungen" bölümü, `KAIKKI-DE`).
   - Kaynakta yoksa Claude çevirir ve anlam `claude` diye işaretlenir; arayüzde "Claude çevirisi" görünür.
   - Her kelimede POS ve anlam tutarlıdır: ilk anlam kelimenin POS'una uyar; farklı türdeki anlam İngilizce kuralıyla aynı biçimde "(isim)", "(fiil)" gibi etiketlenir (SPEC 5.1).
5. **Kaynak kaydı:**
   - `docs/DE_SOURCES.md`: başlık, adres, sürüm/tarih, erişim tarihi, lisans, alınan bilgi, durum.
   - Data dosyalarında her öğe `source_ids` taşır. Bağlanamayan öğe bankaya girmez; yükleyici reddeder, test kırılır.
6. **Doğrulama betiği (`npm run de:verify`, bölüm 13):**
   - Her kelimenin artikel, çoğul ve çekim alanlarını ham kaynak veriyle karşılaştırır.
   - Uyuşmazlık testleri kırar. `npm test` ham veriye ihtiyaç duymaz (içerik özeti + doğrulama kaydı, `ap:verify` deseni).
7. **Yapay zekâ katmanı (ileride):**
   - Dilbilgisi alanlarını (artikel, çoğul, çekim, yardımcı fiil, seviye) yapay zekâ ÜRETMEZ; bunlar her zaman kaynaktan gelir.
   - Yapay zekâ yalnızca geri bildirim verir (cümle, yazı, konuşma); her geri bildirim "tahmini" etiketlidir.
   - Bütün çağrılar `runAiTask` üzerinden yapılır; bütçe ve sahte mod kuralları geçerlidir.
   - Anahtar düzelene kadar Almanca için yapay zekâ adımları kapalıdır (sözlük dahil).
8. **Seviye etiketi:** Goethe listeleri kullanılamadığı için seviye, lemma sıklık sırasından türetilir (ilk 600 A1, sonrası A2) ve her yerde "tahmini" etiketlidir (`cefr_estimated = true`).

---

## 2. Çok dilli yapı

- `words.lang` ve `user_words.lang`: `'en' | 'de'`, varsayılan `'en'`. Mevcut İngilizce satırlar değişmez.
- `user_words.lang` bir tetikleyiciyle `words.lang` değerinden kopyalanır (elle yazılmaz).
- `words.de jsonb`: yalnızca Almanca kelimede dolu (bölüm 3). İngilizce kelimede boş (check).
- Benzersizlik: `(lang, source, lemma, created_by)` (nulls not distinct).
- **Dile göre ayrılan her şey:**
  - `next_fresh_words(p_limit, p_lang default 'en')`, `search_words(…, p_lang default 'en')`.
  - Kuyruk, günün planı, tekrar, günlük test, seviye tespiti, hızlı kontrol, "çok kolay", ağırlıklı seçim, cümleler, günlük yazı kelimeleri, kitap kapsaması, istatistikler, dakika tahmini, sözlük araması, kelime bankası.
  - İngilizce akışların hepsi `lang='en'` ile sorgular. Kural testle korunur (sızıntı testi, bölüm 14).
- `quiz_attempts.lang` (varsayılan `en`), `word_lookups.lang` (varsayılan `en`; PK `(user_id, lemma)` Almanca sözlükte yapay zekâ açılana kadar korunur, sonra `(user_id, lang, lemma)` olur).
- Yeni tablolar: `de_attempts`, `de_answers`, `de_lesson_progress` (bölüm 12).

---

## 3. Kelime bankası

- **Kaynak `de_core`**, ilk aşamada A1–A2 için ~1200 kelime:
  - Sıklık (`FREQ-OS2018`) listesindeki biçimler Wiktionary `form_of` bilgisiyle lemmaya bağlanır, sıklıklar toplanır.
  - Elenir: özel isimler, kaba/argo/hakaret etiketliler, ünlemler, kısaltmalar, iki Wiktionary çıkarımında da bulunmayanlar.
  - "Temel ihtiyaç" tamamlaması: Europass A1/A2 tanımlarındaki konulara göre (kişisel bilgi, aile, sayılar, zaman, alışveriş, yemek, ev, şehir, yol, sağlık, iş/okul, hava) Claude'un seçtiği ~150–200 kelime (`CLAUDE-TOPIC`). Dilbilgisi alanları yine kaynaktan gelir.
- **Kelime alanları** (`data/de/words.json`):
  - `lemma`, `pos` (noun, verb, adjective, adverb, pronoun, preposition, conjunction, determiner, numeral, particle, interjection)
  - İsim: `genders` (`m`/`f`/`n`, birden çok olabilir; ilk değer asıl artikel), `plural` (biçimler; çoğulu yoksa `null` + `plural_none = true`). Yalnız çoğul isimlerde (die Eltern, die Leute, die Ferien) `plural_only = true`; cins ve çoğul alanı olmaz, artikel her zaman `die`.
  - Birden çok çoğul varsa hepsi doğru kabul edilir; kartta ilki gösterilir. Sıra yalnızca kaynaktaki çoğullar arasından seçilebilir (`authored.json` → `pl`, ör. Bank → Banken), yeni değer yazılamaz.
  - Fiil: `present` (ich, du, er, wir, ihr, sie), `preterite` (er/sie/es), `participle` (Partizip II), `aux` (`haben` / `sein` / ikisi). Ayrılabilen fiillerde her kişi için önce ana cümle biçimi, sonra yan cümle biçimi gelir (`rufe an`, `anrufe`); ikisi de doğru kabul edilir. Dönüşlü fiillerde zamir çekime yazılmaz (`freue`, `sich freuen`).
  - `tr_meanings`: 1–3 kısa anlam; her biri `{text, origin: "wiktionary" | "claude"}`
  - `example_de`, `example_tr`: özgün (Claude yazımı, `CLAUDE-EX`)
  - `cefr` + `cefr_estimated`, `rank`, `forms` (sözlük için çekimli biçimler), `source_ids`
- **Bankaya giriş şartı:** `de:verify` sonucu `pass` (bölüm 13).
- **Kaynak eşleme kuralları** (`scripts/de-raw.ts`, `compareFacts`):
  - İsimde asıl girdi: İngilizce Wiktionary'deki ilk girdi + aynı cinsli girdiler. Eş yazımlı başka isimler (der Tag / das Tag gibi) karşılaştırmaya girmez; Almanca Wiktionary girdileri de cins kümesine göre eşlenir.
  - İşlev kelimelerinde (zamir, edat, bağlaç …) iki sürümün tür adları farklı olabildiği için aynı yazımlı her Almanca Wiktionary girdisi kabul edilir; bu kelimelerde dilbilgisi alanı yoktur.
  - Yardımcı fiil kümeleri birebir aynı olmalı; Partizip II, Präteritum ve Präsens biçimleri iki kaynakta kesişmeli. `wir/ihr/sie` biçimleri yalnızca İngilizce Wiktionary'den gelebilir (Almanca Wiktionary başlıkta yalnızca ich/du/er verir).
  - Bütün anlamları kaba/hakaret etiketli kelimeler elenir. "obsolete/archaic" etiketi eleme sebebi değildir (yanlış etiketler görüldü, ör. März).
  - Çelişkili kalanlar `DOĞRULANMADI` olur ve bankaya girmez (2026-12-07 itibarıyla ör. Butter, Zwiebel, Teller, Kopfschmerzen, regnen, anziehen, tanzen, laufen, folgen).

---

## 4. Ayrı kuyruk ve ayarlar

| Ayar | Varsayılan | Aralık | Not |
|---|---|---|---|
| `de_daily_new` | 5 | 0–20 | Almanca günlük yeni kelime |
| `de_review_cap` | 40 | 10–200 | Günlük en fazla tekrar |
| `de_extra_new` | 5 | 0–20 | "Biraz daha çalış" ile günlük ek yeni kelime sınırı |
| `de_require_article` | true | | İsimlerde artikel istenir |
| `de_required` | true | | Almanca görevi zorunlu (bölüm 9) |
| `de_daily_minutes` | 15 | 15–120 | Hedef dakika (plan ekranı) |

- Grup boyutu 5 (sabit).
- Ek çalışma XP üst sınırı günlük 100 (sabit, `gamification.ts`).
- **Uyarlamalı yeni kelime sayısı:** `decideDailyNew` (SPEC 5.9) Almanca istatistiklerle ayrı çalışır; aralık 3–15, adım 2. Karar haftası `profiles.de_weekly_decision_week`.
- `required_tasks` listesine dokunulmaz; Almanca görevin zorunluluğu `de_required` ile belirlenir. (Kayıtlı profillerde `required_tasks` zaten dolu olduğundan ayrı ayar, profile yazmadan varsayılanın geçerli olmasını sağlar.)

---

## 5. Çalışma akışı

- **Günün planı:** carryover (dünden kalan) + `next_fresh_words(n, 'de')`. Plan gün içinde sabittir, `study_days.tasks.german.plan` alanında tutulur.
- **Grup çalışması:** Almancanın kendi bileşenleri (`src/components/de`) İngilizcenin saf durum makinelerini (`group-session.ts`, `review-session.ts`, `new-words-plan.ts`) yeniden kullanır. İngilizce bileşenler İngilizce türlere ve eylemlere bağlı olduğu için ortak kullanılmaz; İngilizce akış değişmeden kalır. Grup 5 kelime.
  - Kart ön yüzü: artikel renkli lemma (isim), çoğul, fiil biçimleri; telaffuz düğmesi.
  - Grup sınavı: TR→DE ve DE→TR karışık; cevap kontrolü bölüm 7.
- **Tekrar:** FSRS (`src/lib/fsrs.ts`), ilk tekrar her zaman ertesi gün. Kuyruk `lang='de'`, sınır `de_review_cap`.
- **"Zaten biliyorum":** İngilizceyle aynı kural.
- **Hızlı kontrol ve "çok kolay" önerisi:** ilk sürümde yalnızca İngilizce. Almanca veri bu hesaplara girmez.

---

## 6. Almancaya özel alıştırmalar

Her oturum 10 soru. Sorular kullanıcının tanıştığı kelimelerden (learning/review/known) seçilir; önceki yanlışlar ağırlığı artırır (`weighting.ts`). Yeterli kelime yoksa (artikel için <4 isim) "önce birkaç kelime öğren" mesajı.

1. **Artikel:**
   - İsim artikelsiz gösterilir; üç düğme: **der** mavi, **die** kırmızı, **das** yeşil.
   - Renk yanında her zaman yazı da vardır (erişilebilirlik); renk kodu ayrıca kartlarda da kullanılır.
   - Birden çok artikelli isimde hepsi doğru sayılır.
2. **Çoğul:** yazılı cevap; "die" isteğe bağlı. Çoğulu olmayan isimler sorulmaz.
3. **Fiil çekimi:**
   - Präsens: kişi zamiri + mastar → çekimli biçim yazılır.
   - Perfekt: önce yardımcı fiil seçilir (haben/sein), sonra Partizip II yazılır. İkisi de verilen fiilde geçerliyse ikisi de doğru.
- Sonuçlar `de_answers` tablosuna yazılır. Yanlışlar hata defterine `source='german'` ile gider (bölüm 10).

---

## 7. Cevap kontrolü

`answer-check.ts` içinde `lang='de'` dalı:

1. **Umlaut katlama:** iki taraf da katlanır: ä→ae, ö→oe, ü→ue, ß→ss. `Strasse` = `Straße`, `Mueller` = `Müller`.
2. **Büyük harf:** büyük/küçük harf farkı cevabı yanlış yapmaz. İsimde büyük harf eksikse sonuç **neredeyse** olur ve "Almanca isimler büyük harfle yazılır" uyarısı gösterilir.
3. **Artikel:**
   - TR→DE isim sorusunda artikel istenir (`de_require_article`). Artikel eksik ya da yanlışsa cevap **yanlış**; mesaj "artikel eksik" ya da "artikel yanlış: der".
   - Artikel kısmında yazım toleransı yoktur. Ayar kapalıysa artikel yazılırsa doğruluğu yine denetlenir, yazılmazsa sorun edilmez.
4. **Yazım toleransı:** ≥5 harfli kelimede Damerau-Levenshtein 1 = **neredeyse** (SPEC 5.6). Almancaya özel alıştırmalarda (çoğul, Präsens, Partizip II) tolerans yoktur: tek harf kişi ya da çoğul ekini değiştirir (`gehst`/`geht`, `Tische`/`Tisch`). Büyük harf kuralı yine geçerlidir.
5. **DE→TR:** Türkçe normalleştirme (SPEC 5.6) aynen.
6. Kabul listesi (`accepted_answers_*`) ve "Aslında doğruydu" itirazı İngilizceyle aynı çalışır.

---

## 8. Telaffuz

- Tarayıcı `speechSynthesis`, dil `de-DE`. Ses seçimi: önce tam `de-DE`, sonra `de` önekli herhangi bir ses.
- Almanca ses yoksa açık Türkçe mesaj: cihazda Almanca ses bulunmadığı ve sistem ayarlarından Almanca ses paketinin eklenebileceği.

---

## 9. Bugün ekranı ve XP

- **Almanca görevi** (`german`): Bugün'de her gün görünür. `de_required` açıksa günün tamamlanması için gereklidir.
- **Tamamlanma ölçütü (iş miktarı):**
  1. Günün Almanca yeni kelimeleri bitti (plan boşsa sayılmaz),
  2. vadesi gelen Almanca tekrarlar bitti ya da `de_review_cap` doldu,
  3. en az 1 kısa alıştırma (≥10 soru, bölüm 6) ya da 1 ders alıştırması bitti.
- Dakikalar ayrıca tahmin edilir ve kaydedilir (bölüm 11): `study_days.tasks.german.minutes`.
- **XP** (`gamification.ts`; İngilizceyle aynı birimler):
  - yeni kelime 10, tekrar 2, doğru alıştırma cevabı 3, görev bitişi +20 (bir kez).
  - Ek çalışma (görev bittikten sonra) aynı birimlerle verir; günlük üst sınır 100 XP (`tasks.german.extraXp`).
- **"Biraz daha çalış"** (görev bitince):
  - Ek yeni kelime grubu: `de_extra_new` sınırına kadar (varsayılan +5).
  - Ek tekrar: zayıf kartlarla alıştırma; FSRS'e yazılmaz (erken tekrar zamanlamayı bozar), yalnızca `de_answers`.
  - Ek dilbilgisi alıştırması.
  - **Yarın yükü notu:** "Yarın şu an X tekrar var. +n kelime ≈ yarın +a–b tekrar (tahmini)". a = n (FSRS ilk tekrarı her zaman ertesi gün); b = ⌈n × (1 + 2 × son 14 günün Almanca "Bilemedim" oranı)⌉.

---

## 10. Hata defteri, sözlük, dışa aktarma

- **Hata defteri:**
  - Alıştırma yanlışları `log_errors('german', …)` ile yazılır. Kategoriler: artikel → `article`, çoğul ve çekim → `agreement`, yazım → `spelling`.
  - Etiket "Almanca". İngilizce "Hatalarımdan çalış" ve "Hata tekrarı" görevi `german` kaynağını dışlar.
- **Sözlük (SPEC 5.10):**
  - Almanca bölümdeki öğrenme metinleri `<TappableText lang="de">` ile sarılır; Almanca `cleanWord` ä/ö/ü/ß ve büyük harfi korur.
  - Arama sırası: Almanca bankada lemma, sonra çekimli biçim (`words.de->'forms'`). Yapay zekâ adımı Almanca için kapalı. Bankada yoksa "Bu kelime Almanca bankada yok".
  - "Desteme ekle" yalnızca banka kelimesini öne alır (`prioritized_at`); öne alınan kelime ertesi günün Almanca planında devreden kelimelerden sonra ilk sırada gelir. Elle Almanca kelime ekleme ilk sürümde yok.
- **Kelimeler sayfası:** `EN | DE` seçici (`?lang=de`). Almanca listede artikel renkli, çoğul ve seviye ("tahmini") görünür. Almanca kelimenin ayrı detay sayfası, dışa aktarma ve kaynak filtresi ilk sürümde yok.
- **Verilerimi indir:** `de_attempts`, `de_answers`, `de_lesson_progress` eklenir; `user_words` satırları `lang` taşır.

---

## 11. Plan ve süre tahmini (`/german`)

- **Dakika tahmini:** İngilizce yöntemi (`estimateMinutes`: cevaplar arası süre, 5 dk'dan uzun boşluk sayılmaz), günün Almanca olaylarına uygulanır: Almanca `review_logs` + `de_answers`.
- **Ortalama:** son 14 günün Almanca dakikaları toplamı / 14. Almanca etkinliği olan gün sayısı 7'den azsa 15 dk varsayılır ve ekranda "yeterli veri yok, 15 dk varsayıldı" yazar.
- **Seviye saatleri:** `GOETHE-FAQ` aralıkları (sıfırdan kümülatif, kurs saati): A1 60–150, A2 150–260, B1 260–490, B2 450–600, C1 600–750, C2 750+.
  - `GOETHE-OGF` (kümülatif 45 dk'lık ders birimi) yalnızca kayıttadır; ekranda kullanılmaz, iki birim karıştırılmaz.
- **Gösterilenler:**
  - Şimdiye kadarki toplam Almanca saat.
  - Gerçek ortalamaya göre A1/A2/B1/B2'ye yaklaşık tarih aralığı.
  - 15 / 30 / 45 dk senaryoları.
- **Uyarı (her zaman görünür):** "Kabaca bir tahmindir, kişiden kişiye değişir. Uygulama dışı çalışma ve kurslar hesaba katılmadı. Goethe rakamları kurs saatidir."
- CEFR seviye açıklamaları yalnızca `EUROPASS-GRID` doğrulanmışsa gösterilir.

---

## 12. Veri modeli

| Tablo / kolon | Açıklama |
|---|---|
| `words.lang`, `words.de` | bölüm 2–3 |
| `user_words.lang` | tetikleyiciyle `words.lang` |
| `quiz_attempts.lang` | grup sınavı dili |
| `word_lookups.lang` | varsayılan `en`; PK değişikliği Almanca yapay zekâ açılınca (bölüm 2) |
| `profiles.de_placement_page`, `de_placement_completed_at`, `de_weekly_decision_week` | Almanca seviye tespiti ve haftalık karar |
| `de_attempts` | `id`, `user_id`, `kind` (article/plural/conjugation/grammar/extra), `study_date`, `lesson_id`, `total`, `correct`, `extra bool`, `started_at`, `finished_at` |
| `de_answers` | `id`, `user_id`, `attempt_id`, `kind`, `word_id` (boş olabilir), `item_id`, `prompt`, `answer`, `expected`, `result` (correct/almost/wrong), `created_at` |
| `de_lesson_progress` | `user_id`, `lesson_id` (PK birlikte), `best_score`, `completed_at`, `updated_at` |
| `error_log.source` | `german` eklenir |
| `study_days.tasks.german` | `{done, count, plan, newDone, reviewsDone, practiced, minutes, extraNew, extraXp, finishXp}` |

---

## 13. Doğrulama (`npm run de:verify`)

- `scripts/de-fetch.ts`: kaynakları `.cache/de/` klasörüne indirir (gitignore); URL, boyut, sha256 ve dump tarihini `data/de/sources.lock.json` dosyasına yazar.
- `scripts/de-build.ts`: ham veriden `data/de/candidates.json` üretir (bölüm 3).
- `scripts/de-verify.ts`:
  - Her kelimenin `genders`, `plural`, `present`, `preterite`, `participle`, `aux` alanlarını İngilizce Wiktionary (`KAIKKI-EN-DE`) ile karşılaştırır; Almanca Wiktionary (`KAIKKI-DE`) ile çapraz kontrol eder. İki kaynak çelişirse `DOĞRULANMADI`.
  - Örnek cümlede lemmanın doğrulanmış biçimlerinden biri geçmeli (ayrılabilen fiilde "rufe … an" gibi bütün parçalar).
  - Kelimenin `forms` listesi ham kaynaklardaki biçimlerin alt kümesi olmalı.
  - Dilbilgisi dersleri (`data/de/grammar.json`): her tablo hücresi ve cevap dayanağa (`b`) bağlıdır. Banka dayanakları (Präsens kişisi, Partizip II, yardımcı fiil, cins, çoğul) `words.json` ile; ham dayanaklar `KAIKKI-EN-DE` etiketli biçimleriyle (ör. `der` + accusative masculine singular = `den`; zamirde biçimin kendi girdisi, ör. `dich` = `du` accusative), edatların hâli `KAIKKI-DE` "with-dative"/"with-accusative" etiketiyle karşılaştırılır. Ayrıca derslerdeki her Almanca kelime bankada ya da ham kaynakta bir biçim olarak bulunmalı (özel adlar `names` ile muaf).
  - Çıktı `data/de/verification.json`: `{sources: {id: sha256}, items: {lemma: {hash, result, problems?}}, lessons: {id: {hash, result, problems?}}}`.
- `src/lib/de/grammar.test.ts`: her dersin kaydı olmalı, `result = pass`, `hash` eşleşmeli; banka dayanakları ham veri olmadan da denetlenir.
- `src/lib/de/content.test.ts`: her öğenin kaydı olmalı, `result = pass`, `hash` eşleşmeli, artık kayıt olmamalı. Şema kuralları (isimde artikel, fiilde yardımcı fiil, 1–3 anlam, geçerli `source_ids`). Ham veri gerekmez.
- `.cache/de/` veri hattı bitince silinebilir: `npm test` ona ihtiyaç duymaz; `de:verify` yalnızca içerik değişince gerekir ve `de-fetch` dosyaları yeniden indirir. kaikki eski dump'ı kaldırmışsa hash uymaz; yeni dump ile `de:verify` yeniden çalışır, farklar raporlanır.

---

## 14. Rotalar ve menü

- Alt menüye sekme eklenmez. Çalış'ta "Almanca" grubu; `/german` sayfaları Çalış sekmesini vurgular.
- `/german` ana ekran (bugün, alıştırmalar, görev bitince "Biraz daha çalış" bölümü, plan, süre tahmini) · `/german/learn?g=N` grup çalışması (`&extra=1` ek grup) · `/german/review` tekrar · `/german/practice?kind=article|plural|conjugation|review` alıştırma (`review` = ek tekrar) · `/german/grammar`, `/german/grammar/[id]` dersler · `/german/placement` seviye tespiti · `/german/resources` kaynaklar.
- **Sızıntı testi:** `+e2e` hesabında Almanca kelime ve ilerleme varken İngilizce akışlarda (yeni kelimeler, tekrar, günlük test, kelime bankası, seviye tespiti, hızlı kontrol, "çok kolay", sözlük, kitap kapsaması, istatistikler) hiçbir Almanca kelime görünmez ve İngilizce sayılar değişmez. Birim testi + e2e.

---

## 15. Dilbilgisi mini dersleri (A1–A2)

- ~18 kısa ders; her ders: özgün Türkçe açıklama (kısa), özgün örnekler, 5–10 soruluk alıştırma (belirlenimci cevaplar).
- Sıra DW Nicos Weg ders sırasına ve Europass tanımlarına dayanır. Her ders en az bir kaynağa bağlanır (`DW-NICOS` ders sayfası ya da Wiktionary eki).
- Konular (öneri sırası): Präsens ve şahıs zamirleri · sein/haben · W-soruları ve fiil 2. sırada · Ja/Nein soruları · Genus, ein/kein · Nominativ/Akkusativ · Çoğul · İyelik artikelleri · Modal fiiller · Ayrılabilen fiiller · nicht/kein · Perfekt (haben/sein + Partizip II) · Dativ ve edatlar · Wechselpräpositionen · weil/dass · Präteritum (sein/haben) · Komparativ · Dönüşlü fiiller.
- Ders ilerlemesi `de_lesson_progress`. Ders alıştırması görevin "1 alıştırma" şartını karşılar.

---

## 16. Seviye tespiti

- Bankanın ilk 300 kelimesi (sıklık sırası), sayfa başı 30. "Biliyorum" işaretlenen kelime `known` (`known_reason='placement'`).
- Yarıda bırakılabilir; kaldığı sayfa `profiles.de_placement_page`, bitiş `de_placement_completed_at`. İngilizce seviye tespiti bileşenleri `lang` ile yeniden kullanılır.

---

## 17. Kaynaklar sayfası (`/german/resources`)

- Her bağlantı "resmi" ya da "yardımcı" etiketlidir ve `DE_SOURCES.md` içinde doğrulanmıştır. Doğrulanmamış bağlantı gösterilmez.
- DW Nicos Weg (resmi, A1–B1, ücretsiz). DW Learn German ana sayfası (resmi). Goethe ücretsiz alıştırmalar (doğrulanınca).

---

## 18. Kabul

- [ ] İngilizce ve AP testlerinin hepsi değişmeden geçiyor; sızıntı testleri geçiyor.
- [ ] Gerçek hesapta migration öncesi ve sonrası İngilizce satır sayıları aynı.
- [ ] Her Almanca kelime `de:verify` ile `pass`; doğrulanmamış öğe bankada yok.
- [ ] Almanca görevi iş miktarına göre tamamlanıyor; ek çalışma XP'si 100 ile sınırlı.
- [ ] Artikel, çoğul, çekim alıştırmaları; umlaut, büyük harf ve artikel kuralları çalışıyor.
- [ ] Plan ekranı 14 günlük ortalamayı ve 15/30/45 senaryolarını kaynaklı gösteriyor.
- [ ] e2e masaüstü + iPhone geçiyor; 360 px'te taşma yok.
