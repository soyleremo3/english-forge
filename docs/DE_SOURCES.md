# Almanca kaynak kaydı

Almanca bölümündeki her veri bu dosyadaki bir kaynak kimliğine (`source_id`) bağlanır. Kurallar `docs/DE_SPEC.md` bölüm 1'de.

- **Kaynak önceliği:**
  1. Avrupa Konseyi CEFR belgeleri (resmi AB yansısı Europass), Goethe-Institut ve Deutsche Welle resmi sayfaları.
  2. Dilbilgisi: açık lisanslı Wiktionary verisi (kaikki.org / wiktextract). Duden yalnızca kontrol amaçlı.
  3. Sıklık: açık lisanslı derlem listeleri.
- **Durum değerleri:**
  - `doğrulandı`: sayfa ya da dosya okundu, bilgi orada görüldü.
  - `Claude sohbetinde okundu`: Goethe resmi sayfası; Claude sohbetinde (claude.ai) okundu, Claude Code erişemedi (sunucu otomatik erişime 403 döndürüyor). Bilgiyi kullanıcı iletti.
  - `kısmen okundu`: sayfanın bir kısmı okunabildi.
  - `DOĞRULANMADI`: hiçbir kaynakta görülmedi ya da kaynaklar çelişiyor; içerikte kullanılmaz, ekranda gösterilmez.
- **Telif:** Goethe ve DW içerikleri © sahiplerine aittir; repoya kopyalanmaz, yalnızca bağlantı verilir. Bilgiler kendi cümlelerimizle özetlenir.

**Son doğrulama:** 2026-12-07

## Veri kaynakları (CC BY-SA)

### KAIKKI-EN-DE: İngilizce Wiktionary'nin Almanca girdileri (kaikki.org / wiktextract)
- **Adres:** https://kaikki.org/dictionary/German/index.html → `https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz` (sıkıştırılmış 99,3 MB, açık 1,1 GB).
- **Sürüm:** sayfadaki ifade: "structured data extracted on 2026-10-30 from the enwiktionary dump dated 2026-10-01 using wiktextract (19f9a30 and 6f96ddf)". Dosya Last-Modified: 2026-10-30. Erişim: 2026-12-07. sha256: `data/de/sources.lock.json`.
- **Düzeltme (2026-12-07):** ilk planda `dictionary/downloads/de/de-extract.jsonl.gz` adresi yazılmıştı. Örnek satırlar incelenince bu dosyanın İngilizce Wiktionary'nin Almanca girdileri değil, Almanca Wiktionary'nin bütün dilleri (`lang: "Deutsch"`, `"Latein"` …) olduğu görüldü; kullanılmadı, silindi.
- **Lisans:** "This data is made available under the same licenses as Wiktionary - both CC-BY-SA and GFDL" (https://kaikki.org/dewiktionary/). Wiktionary metni CC BY-SA 4.0 ve GFDL (`WIKT-COPY`). Biz CC BY-SA 4.0'ı seçiyoruz. Çıkarım aracı wiktextract MIT lisanslı (Tatu Ylönen); yalnızca verisi kullanılır.
- **Buradan alınanlar:** POS; isimlerde cinsiyet ve çoğul biçimleri; fiillerde Präsens çekimi, Präteritum, Partizip II, yardımcı fiil; `form_of` (çekimli biçim → lemma); kaba/argo etiketleri (eleme için).
  - Örnek görüldü (sayfa görünümü): `gehen` → "third-person singular present geht, past tense ging, past participle gegangen, auxiliary sein"; `Haus` → neuter, plural Häuser.
- **Durum:** lisans doğrulandı; adres ve sürüm sayfada doğrulandı.

### KAIKKI-DE: Almanca Wiktionary (de.wiktionary), Almanca girdiler
- **Adres:** https://kaikki.org/dewiktionary/Deutsch/index.html → `https://kaikki.org/dewiktionary/Deutsch/kaikki.org-dictionary-Deutsch.jsonl.gz` (sıkıştırılmış 314,4 MB).
- **Sürüm:** sayfadaki ifade: "structured data extracted on 2026-11-01 from the dewiktionary dump dated 2026-11-01 using wiktextract (19f9a30 and 6f96ddf)". Erişim: 2026-12-07. sha256: `data/de/sources.lock.json`.
- **Lisans:** aynı (CC BY-SA / GFDL).
- **Buradan alınanlar:**
  - Türkçe çeviriler ("Übersetzungen", Türkisch). Örnek görüldü: Haus → "ev", "hane", "aile"…
  - Cinsiyet, çoğul ve fiil biçimleri için çapraz kontrol (`KAIKKI-EN-DE` ile çelişen öğe `DOĞRULANMADI`).
- **Durum:** lisans doğrulandı; adres ve sürüm sayfada doğrulandı; dosyada `lang: "Deutsch"`, `pos_title` ("Substantiv"), `tags` (ör. `neuter`) alanları görüldü.

### WIKT-COPY: Wiktionary:Copyrights
- **Adres:** https://en.wiktionary.org/wiki/Wiktionary:Copyrights
- **Alınan:** metin "dual-licensed … under both the Creative Commons Attribution-ShareAlike 4.0 International License" ve GNU FDL (1.1 ya da sonrası). Sayfa alt bilgisi de CC BY-SA 4.0 diyor.
- **Erişim:** 2026-12-07. **Durum:** doğrulandı.

### FREQ-OS2018: FrequencyWords (Hermit Dave), OpenSubtitles 2018 Almanca
- **Adres:** https://github.com/hermitdave/FrequencyWords → `content/2018/de/de_50k.txt` (ham: `https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/de/de_50k.txt`).
- **Lisans:** "MIT License for code." ve "CC-by-sa-4.0 for content." (README). Kaynak derlem: OpenSubtitles (http://www.opensubtitles.org).
- **Buradan alınanlar:** biçim sıklıkları (lemma sıklığı `form_of` ile toplanır); seviye etiketi (tahmini) bu sıraya dayanır.
- **Erişim:** 2026-12-07. sha256: `data/de/sources.lock.json`. **Durum:** doğrulandı.

## Resmi bilgi kaynakları (yalnızca bilgi ve bağlantı)

### GOETHE-FAQ: Goethe-Institut London, sık sorulan sorular (seviye başına saat)
- **Adres:** https://www.goethe.de/ins/gb/de/sta/lon/kur/faq.html
- **Alınan (kullanıcının ilettiği okuma, 2026-12-07):** yaklaşık saatler A1 60–150 saat (80–200 UE), A2 150–260 saat (200–350 UE), B1 260–490 saat (350–650 UE), B2 450–600 saat (600–800 UE), C1 600–750 saat, C2 750+ saat. 1 UE = 45 dk ders.
- **Kullanım:** plan ekranındaki seviye saatleri (`DE_SPEC` 11). Saatler sıfırdan kümülatif kurs saatidir.
- **Durum:** Claude sohbetinde okundu (Goethe resmi sayfası; Claude Code erişemedi, HTTP 403). Arama sonucu özeti de aynı rakamları veriyordu.

### GOETHE-OGF: Goethe-Institut Bosna-Hersek, sınav/seviye sayfası
- **Adres:** https://www.goethe.de/ins/ba/de/m/spr/prf/ogf.html
- **Alınan (kullanıcının ilettiği okuma, 2026-12-07):** kümülatif ders birimi (45 dk): A1 ~150, A2 ~300, B1 ~450, B2 ~600, C1 ~750, C2 ~900.
- **Kullanım:** yalnızca kayıt. Birimi farklı (UE, kümülatif tek değer) olduğu için ekranda `GOETHE-FAQ` ile karıştırılmaz.
- **Not:** iki Goethe sayfası farklı ölçü veriyor (aralık + saat ve tek değer + UE). Çelişki sayılmadı, çünkü ölçüler farklı; ekranda yalnızca `GOETHE-FAQ`.
- **Durum:** Claude sohbetinde okundu.

### EUROPASS-GRID: Europass, CEFR öz değerlendirme tablosu
- **Adres:** https://europass.europa.eu/en/common-european-framework-reference-language-skills
- **Alınan:** dinleme, okuma, konuşma, yazma için A1–C2 "yapabilirim" tanımları (ör. A1 dinleme: "I can recognise familiar words and very basic phrases concerning myself, my family and immediate concrete surroundings when people speak slowly and clearly."). "Temel ihtiyaç" konu seçimi ve dersler sırası için yön.
- **Lisans:** Europass kullanım koşulları; metin kopyalanmaz, kısa Türkçe özet + bağlantı.
- **Durum:** kısmen okundu (2026-12-07). Avrupa Konseyi sayfaları (coe.int, rm.coe.int) HTTP 403. Tam okunamazsa seviye açıklamaları ekranda gösterilmez.

### DW-NICOS: Deutsche Welle, Nicos Weg
- **Adres:** https://learngerman.dw.com/en/nicos-weg/c-36519789
- **Alınan:** sayfa başlığı "Nicos Weg"; açıklama "Free German Courses Level A1 to B1", "free of charge". İlk yayın 2017-06-27 (sayfa verisi).
- **Kullanım:** kaynaklar sayfası (resmi), dilbilgisi dersleri sırası ve ders bağlantıları.
- **Telif:** © DW; yalnızca bağlantı.
- **Erişim:** 2026-12-07. **Durum:** doğrulandı.

### DW-LEARN: Deutsche Welle, Learn German ana sayfası
- **Adres:** https://learngerman.dw.com/en/learn-german/s-9528 (`/en/overview` buraya yönlenir)
- **Alınan:** sayfa başlığı "Learn German online for free | A1-C1"; açıklama "free German courses for levels A1 to C1 - using interactive exercises, audios, videos" (sayfa verisi).
- **Kullanım:** kaynaklar sayfası (resmi). **Telif:** © DW; yalnızca bağlantı.
- **Erişim:** 2026-12-07 (WebFetch aracı reddetti; curl ile HTTP 200 okundu). **Durum:** doğrulandı.

### WIKT-MAIN: Wiktionary ana sayfası
- **Adres:** https://en.wiktionary.org/wiki/Wiktionary:Main_Page (HTTP 200, 2026-12-07).
- **Kullanım:** kaynaklar sayfası (yardımcı); dersler ayrıca ilgili girdilere bağlanır (`https://en.wiktionary.org/wiki/<lemma>#German`). **Durum:** doğrulandı.

### GOETHE-UEBEN: Goethe-Institut, ücretsiz Almanca alıştırmaları
- **Adres:** henüz doğrulanmadı (goethe.de HTTP 403).
- **Durum:** DOĞRULANMADI; kaynaklar sayfasında gizli. Adres Claude sohbetinde doğrulanırsa eklenir.

## İç işaretler

| id | Anlamı |
|---|---|
| `CLAUDE-TR` | Kaynakta Türkçe karşılık yoktu; anlam Claude çevirisi |
| `CLAUDE-EX` | Örnek cümle ve Türkçesi özgün, Claude yazımı |
| `CLAUDE-TOPIC` | Kelime "temel ihtiyaç" tamamlaması olarak Claude tarafından seçildi (Europass A1/A2 konuları) |
| `CLAUDE-LESSON` | Dilbilgisi açıklaması özgün, Claude yazımı; kuralın kendisi bağlı kaynakta |

## Kullanılmayanlar

- **wordfreq** (https://github.com/rspeer/wordfreq): kod Apache, veri CC BY-SA 4.0; ama README "the data is unlikely to be updated again" diyor (sunset). Almanca altyazı kısmı zaten `FREQ-OS2018`.
- **Leipzig Corpora Collection:** CC BY 4.0, ama haber/web metni; konuşma dili hedefi için altyazı sıklığı tercih edildi.
- **Goethe-Zertifikat kelime listeleri, ders kitapları, DW metinleri:** telif; kopyalanmaz, seviye etiketi için de kullanılmaz.
- **Duden:** yalnızca elle kontrol; veri alınmaz.

## Banka (DE-2, 2026-12-07)

- `data/de/candidates.json`: sıklık listesinin ilk 2000 lemması + `data/de/topic-words.json` (Claude seçimi, `CLAUDE-TOPIC`); 2201 aday, en az bir türü doğrulanan 1955.
- `data/de/authored.json`: Claude yazımı Türkçe anlamlar ve özgün örnek cümleler (dilbilgisi alanı YOK). İsteğe bağlı `pl`, kaynaktaki çoğullardan hangisinin önce gösterileceğini seçer.
- `data/de/words.json` (`scripts/de-assemble.ts`): 1286 kelime (tahmini A1 600, A2 686). 1560 anlamın 802'si Claude çevirisi (`CLAUDE-TR`), gerisi Almanca Wiktionary Türkçe çevirisiyle eşleşiyor.
- `data/de/verification.json` (`npm run de:verify`): 1286/1286 `pass`.
- Konu listesinden doğrulanamayıp bankaya girmeyenler: Butter, Zwiebel (cins çelişkisi), Teller (İngilizce kaynakta cins yok), Kopfschmerzen (cins/çoğul), regnen (kişisiz fiil, Präsens tablosu yok), anziehen, tanzen (yardımcı fiil çelişkisi), Deutsch, Türkisch (İngilizce Wiktionary'de özel isim; sıfat `deutsch` bankada).

## Ham dosyalar ve silme

- Ham dosyalar `.cache/de/` klasöründedir (gitignore). URL, boyut, sha256 ve tarih `data/de/sources.lock.json` dosyasındadır.
- `npm test` ham veriye ihtiyaç duymaz (`data/de/verification.json` yeterli). `npm run de:verify` yalnızca Almanca içerik değişince gerekir; `npx tsx scripts/de-fetch.ts` dosyaları yeniden indirir.
- kaikki eski dump'ı kaldırmışsa hash uymaz: yeni dump ile `de:verify` yeniden çalışır, değişen alanlar raporlanır, bu dosya güncellenir.

## Her yıl Eylül'de kontrol edilecekler

- [ ] Goethe saat tahminleri (`GOETHE-FAQ`) değişti mi?
- [ ] DW Nicos Weg ve diğer bağlantılar açılıyor mu?
- [ ] Yeni kaikki dump'ı ile `de:verify` farkları.
