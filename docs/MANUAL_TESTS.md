# Elle denemeler

Bütün aşamalar bitti. Bu liste **telefonda, yayındaki adreste** izlenecek sırada. Otomatik testlerin (birim testleri, Playwright, `+e2e` otomasyon hesabı) doğruladıkları da burada; elle denemenin amacı **gerçek telefonda** görünüm, his ve akışın doğru olduğunu görmek.

**Adres:** https://english-forge-two.vercel.app

## Kural: hangi hesapla?

| Hesap | Ne için | Ne yapılmaz |
|---|---|---|
| **Gerçek hesabın** (kendi e-postan) | Yalnızca **doğal kullanım**: ilk gün (Bölüm 1) ve sonraki günler (Bölüm 1b). Gerçekten çalışır gibi kullan. | Bilerek yanlış cevap, itiraz denemesi, sıfırlama, askıya alma, ayar değiştirme, kitap/video silme, yapay zekâ denemesi, tarih kaydırma **yapılmaz**. Gerçek verin bozulmasın. |
| **`+test` hesabı** (`ALLOWED_EMAILS` içindeki `+test` adresi) | Geri kalan **her şey**: hata ve kenar durumları, ayarlar, yapay zekâ, kitaplık, videolar, IELTS. | — |
| **`+test` + bilgisayar** (`npm run dev`, `http://localhost:3000`) | Geliştirici araçları ve tarih kaydırma (Ek A). Yayında bu araçlar yoktur. | Gerçek hesapla geliştirici araçları **asla** kullanılmaz. |
| `+e2e` hesabı | Yalnızca otomatik testler. Elle **kullanılmaz** (her çalıştırmada şifresi değişir). | — |

Hesap değiştirmek için: Ben → Çıkış yap → diğer e-postayla gir.

## Öncelik sırası

**Öncelik 1 — ilk gün kullanacakların (önce bunlar)**

1. Bölüm 0: Ana ekrana ekle (bir kez).
2. Bölüm 1: **Gerçek hesabınla** ilk gün: giriş → seviye tespiti → Bugün ekranı → yeni kelimeler (grup + sınav) → günlük test → cümleler → kutlama.
3. Bölüm 1b: Ertesi gün, **gerçek hesabınla**: tekrar kartları, Bugün ekranı, seri.
4. Bölüm 2–8: **`+test` hesabıyla** aynı çekirdek akışın hata ve kenar durumları: giriş hataları, Bugün ekranı, grup çalışması, grup sınavı (yanlış, neredeyse, itiraz), günlük test, cümleler, kutlama.

**Öncelik 1b — yeni (2026-12-02)**

- Bölüm 22: **Gerçek hesabınla** seviye tespitine devam (doğal kullanım: kaldığın 3. sayfadan sürdür).
- Bölüm 21: Her yerde sözlük, önce **iPhone Safari**'de okuyucu (21.1–21.3), sonra diğer ekranlar (`+test`; her yeni kelime 1 sözlük hakkı harcayabilir).

**Öncelik 2 — ilk haftada (`+test`)**

5. Bölüm 9–13: Kelime bankası, Ayarlar ve veri, Ben sayfası, Lisans, telefona özgü kontroller.
6. Ek A ve Ek B: tarih kaydırma (seri, dondurma, haftalık rapor) ve klavye kısayolları, bilgisayarda.

**Öncelik 3 — sonraki aşamalar (`+test`, yapay zekâ hakkı harcar)**

7. Bölüm 15–16: Yapay zekâ cevap/cümle kontrolü, günlük yazı, hata defteri.
8. Bölüm 17–18: Kitaplık, okuyucu, videolar.
9. Bölüm 19–20: IELTS Writing, Speaking, 4/3/2, Reading, Listening.

Her satır: **ne denenecek** → **ne görülmeli**.

---

## 0. Ana ekrana ekle (iPhone)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 0.1 | iPhone'da **Safari** ile adresi aç | Giriş sayfası |
| 0.2 | Alttaki **Paylaş** (kare + yukarı ok) → aşağı kaydır → **Ana Ekrana Ekle** | Ad "EnglishForge", indigo zeminli beyaz "E" + sarı kıvılcım ikonu → **Ekle** |
| 0.3 | Ana ekrandaki ikona dokun | Safari adres çubuğu ve alt araç çubuğu **olmadan** tam ekran açılır |
| 0.4 | Üstteki durum çubuğu (saat, pil) | Okunuyor; sayfa içeriği saatin altına girmiyor |
| 0.5 | Alttaki menü | Bugün · Çalış · Kelimeler · Kitaplık · Ben; menü ekranın alt çizgisinin (ana ekran çubuğu) üstünde, dokunması rahat |
| 0.6 | Telefonu koyu moda al | Uygulama koyu renge geçer, yazılar okunur |
| 0.7 | Uygulamayı kapat (yukarı kaydır), tekrar aç | Giriş gerekmez, oturum duruyor (girişten sonra) |
| 0.8 | Android varsa: Chrome → ⋮ → Ana ekrana ekle | Aynı ikonla tam ekran açılır |

## 1. Gerçek hesapla ilk gün

Kendi e-postanla gir (şifreyi daha önce `npm run users` ile belirlemiş olmalısın). Bu bölümde yalnızca doğal kullan; hata denemesi yapma.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 1.1 | Ana ekran ikonundan aç, e-posta + şifreyle gir | Bugün ekranı; telefonda klavye açıkken e-posta/şifre kutusu görünür |
| 1.2 | Üstteki "Önce bildiğin kelimeleri işaretle" → Başla | Seviye tespiti, "Sayfa 1/N", 50 kelime, her satırda Biliyorum / Bilmiyorum |
| 1.3 | Bildiklerini işaretle, birkaç sayfa ilerle, "Şimdilik bitir" | Bugün'e döner; davet yerine küçük "Seviye tespitine devam et (X/Y)" kartı (Bölüm 22) |
| 1.4 | Bugün ekranı | Seri "Bugün başla", ilerleme halkası 0/x, 4 görev: Tekrar (bugün kart yok → tamam), Yeni kelimeler, Günlük test (kilitli), Cümleler |
| 1.5 | Yeni kelimeler → ilk grup | İşaretlediğin "biliyorum" kelimeleri gelmiyor; kart dokununca dönüyor |
| 1.6 | Grubu bitir → sınav | Klavye açılınca soru ve cevap kutusu görünür; alt menü klavye açıkken gizli |
| 1.7 | Bütün grupları bitir → Günlük test | Açılır; bitince puan kaydedilir |
| 1.8 | Cümleler → 3 cümle | Klavye cümle kutusunu ve Kaydet düğmesini örtmüyor; 3. cümlede görev tamam |
| 1.9 | Son görev bitince | Kutlama: konfeti, "Gün tamamlandı!", günün özeti; seri 1; "İlk gün" rozeti bildirimi |
| 1.10 | Ben | Seri 1, takvimde bugün renkli, rozet vitrininde ilk rozet |

## 1b. Ertesi gün (gerçek hesap)

Doğal kullan; bilerek hata yapma. Dondurma hakkı 7 günlük seriden sonra kazanılır, 1b.5'i ancak o zaman görürsün (ya da Ek A'da `+test` ile).

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 1b.1 | Sabah 04:00'ten sonra uygulamayı aç | Yeni gün: görevler sıfırlanmış, seri 1 (bugün tamamlanınca 2) |
| 1b.2 | Tekrar | Dünün kelimeleri; Türkçe yüzle başlar, her 5. kart yazılı soru |
| 1b.3 | "Bilemedim" denen kart | Ana turdan sonra ek turda tekrar gelir |
| 1b.4 | Günü tamamla | Seri 2, takvimde iki gün |
| 1b.5 | Bir gün hiç açma, ertesi gün aç | Seri bozulmaz (dondurma hakkı varsa), takvimde kaçırılan gün mavi |

## 2. Giriş (`+test` hesabı)

Ben → Çıkış yap; `+test` e-postasıyla devam et.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 2.1 | `ALLOWED_EMAILS` dışında bir e-postayla dene | "Bu uygulama özel…" mesajı, giriş yok |
| 2.2 | `+test` e-postası, yanlış şifre | "E-posta ya da şifre hatalı.", e-posta kutuda kalır |
| 2.3 | Doğru şifre | Bugün ekranı |

## 3. Bugün ekranı

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 3.1 | Bugün ekranını aç | Seri, ilerleme halkası, XP, seviye ve 4 görev |
| 3.2 | Yeni kelimeler bitmeden Günlük test satırı | "Kilitli", "Yeni kelimeler bitince açılır" |
| 3.3 | Sayfanın en altına kaydır | Son görev satırı alt menünün altında kalmıyor |

## 4. Grup çalışması

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 4.1 | Bugün → Yeni kelimeler | "Grup 1/N", ön yüzde Türkçe anlam ve kelime türü |
| 4.2 | Karta dokun | Akıcı dönme; İngilizce kelime, telaffuz, örnek cümle |
| 4.3 | Telaffuz butonu | Kelime seslendirilir (sessiz mod kapalıyken) |
| 4.4 | "Bildim" | Kelime sonraki turda gelmez; "Aktif x/8" azalır |
| 4.5 | "Bilemedim" | Kelime sonraki turda yine gelir |
| 4.6 | Hepsine "Bildim" | "Bu grubu bir daha çalışmak ister misin?" |
| 4.7 | "Evet, bir tur daha" | 8 kelime yeniden aktif, Tur 2 |
| 4.8 | Tekrar hepsine Bildim → "Hayır, sınava geç" | Grup sınavı |
| 4.9 | Bir kartta "Bunu zaten biliyorum" | Kelime çıkar, yerine sıradaki gelir |
| 4.10 | Çalışma ortasında uygulamayı kapat, aç | Kaldığın kart ve turdan devam |

## 5. Grup sınavı

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 5.1 | Sorular | Karışık yön: "İngilizcesini yaz" / "Türkçesini yaz" |
| 5.2 | Cevap kutusuna dokun | Klavye açılır; soru kartı, kutu ve "Kontrol et" görünür; alt menü gizli |
| 5.3 | Doğru cevap | Yeşil "Doğru!"; "Sonraki" |
| 5.4 | 5+ harfli kelimede tek harf hatası | Sarı "Neredeyse", doğru sayılır |
| 5.5 | Yanlış cevap | Kırmızı "Yanlış", "Doğrusu: …" |
| 5.6 | Türkçe karakter / büyük harf (ör. "IŞIK") | Doğru kontrol edilir |
| 5.7 | Sonuçta bir yanlışa "Aslında doğruydu" | "İtiraz edildi", puan düzelir |
| 5.8 | Kaydet | "+XP"; sonraki grup açılır |
| 5.9 | "Yanlışları tekrar çalış" | Yalnızca yanlışlarla kısa tur + mini sınav |

## 6. Günlük test

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 6.1 | Bütün gruplar bitince Günlük test | Bugünün kelimeleri, yazılı, karışık yön |
| 6.2 | Ortada uygulamayı kapat-aç | Aynı soru listesi, kaldığın yer |
| 6.3 | Bitir, kaydet | "Puanın %x, +XP"; Bugün'de Tamamlandı |

## 7. Cümleler

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 7.1 | Cümleler | Sınavda yanlış yaptıkların başta, "sınavda zorlandın" etiketiyle; yapay zekâ kapalıyken "Yapay zekâ kapalı… örnek cümleyle kendin karşılaştır" notu |
| 7.2 | Cümle yaz | Klavye kutuyu ve Kaydet'i örtmüyor |
| 7.3 | Kaydet ×3 | Sayaç 3/3, "Görev tamamlandı" |
| 7.4 | 4. cümle | Sayaç 4/3, yine +XP |

## 8. Kutlama ve rozet

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 8.1 | Son zorunlu görevi bitir | Konfeti, günün özeti, kazanılan rozetler |
| 8.2 | "Kapat", uygulamayı yeniden aç | Kutlama yeniden çıkmaz; "✓ Gün tamamlandı" şeridi |
| 8.3 | iPhone Ayarlar → Erişilebilirlik → Hareket → "Hareketi Azalt" açıkken 8.1 (başka gün) | Konfeti yok, kart var |
| 8.4 | Rozet bildirimi | Alt menünün üstünde, birkaç saniyede kapanır, × ile de kapanır |

## 9. Kelime bankası

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 9.1 | Kelimeler | Liste, toplam sayı, 50'li sayfalama; yatay kaydırma yok |
| 9.2 | İngilizce ("run") ve Türkçe ("koşmak", "IŞIK") ara | İlgili kelimeler |
| 9.3 | Durum, kaynak, CEFR, eklenme filtreleri; sıralama; Kart görünümü | Doğru sonuçlar; kartlar telefonda tek sütun |
| 9.4 | Bir kelimeyi aç | Anlamlar, örnek, cümlelerin, geçmiş, sonraki tekrar, hatırlama % |
| 9.5 | Anlamları değiştir, alternatif ekle/sil | Kaydedilir; sınavda yeni anlam doğru sayılır |
| 9.6 | Askıya al / çıkar; Sıfırla | Askıdaki gelmez; sıfırlanan "Yeni" olur |
| 9.7 | "+ Kelime ekle" | Kelime sayfası açılır; aynı kelimeyi tekrar eklemek "zaten bankada" der |
| 9.8 | "CSV indir" / "Anki TSV indir" (telefonda) | Dosya iner (Dosyalar uygulamasında görünür) |

## 10. Ayarlar ve veri

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 10.1 | Ben → Ayarlar | Bütün alanlar 360 px'te taşmadan; kutuya dokununca klavye alanı örtmüyor |
| 10.2 | Geçersiz değer (grup boyu 20) | Alan kırmızı, kaydedilmez |
| 10.3 | IELTS hedef tarihini değiştir | Ben'deki geri sayım güncellenir |
| 10.4 | "Verilerimi indir" | `englishforge-YYYY-MM-DD.json` iner |
| 10.5 | "Seviye tespitini aç" | Seviye tespiti açılır; bir "biliyorum"u "bilmiyorum" yapınca kelime kuyruğa döner |

## 11. Ben sayfası

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 11.1 | Ben | Seri, en uzun seri, dondurma hakkı, XP/seviye, öğrenilen kelime, NGSL %, tahmini bitiş, IELTS'e kalan gün |
| 11.2 | Aktivite takvimi | Yatay kaydırılır, en yeni hafta sağda; hücreye uzun basınca tarih ve XP |
| 11.3 | Rozet vitrini | 15 rozet; kazanılanlar renkli |
| 11.4 | "Geliştirici araçları" bölümü | **Görünmüyor** (yayında kapalı) |

## 12. Lisans ve atıflar

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 12.1 | Ben → "Lisans ve atıflar" | NGSL / NAWL atfı, CC BY-SA 4.0, kod MIT, Gemini gizlilik notu |
| 12.2 | Bağlantılara dokun | Yeni sekmede açılır; ana ekran uygulamasına geri dönülebilir |
| 12.3 | Çalış → en altta "Rehber" → "Yöntemler" | Kelime, Dinleme ve okuma, Konuşma, Yazma, IELTS taktikleri kartları; alt menüde Çalış seçili; yatay kaydırma yok; "← Çalış'a dön" geri götürür |

## 13. Telefona özgü

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 13.1 | Her sekmeyi gez | Hiçbir sayfa yana kaymıyor, yazı taşmıyor |
| 13.2 | Telefonu yan çevir | İçerik çentik alanına girmiyor |
| 13.3 | Uzun süre (bir gece) sonra aç | Oturum duruyor, giriş istemiyor |

---

## 15. Aşama 2 — Yapay zekâ (`+test` hesabı)

Gerçek Gemini kullanılır: her kontrol 1 istek (model yedeğe geçerse 2). Ayarlardaki sayaçtan izle.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 15.1 | Ben → Ayarlar → Yapay zekâ bölümü | "Yapay zekâ özellikleri açık" anahtarı; altında "Bugünkü yapay zekâ kullanımı: X / 150 istek" |
| 15.2 | Anahtarı aç, Kaydet | Kaydedildi |
| 15.3 | Grup sınavında bir soruya listede olmayan ama doğru bir eşanlam yaz (ör. "happy" → "sevinçli") | Anında "Emin değilim — sınav sonunda yapay zekâ kontrol edecek" (mavi kutu), doğru cevap ve "Aslında doğruydu" |
| 15.4 | Bir soruya da açıkça yanlış bir kelime yaz, sınavı bitir | Kısa süre "Yapay zekâ N cevabı kontrol ediyor…", sonra sonuç: eşanlam "Yapay zekânın kabul ettikleri" listesinde Türkçe notla; yanlış cevap "Yanlışlar"da "Yapay zekâ kabul etmedi: …" notuyla, itiraz butonu duruyor |
| 15.5 | Kaydet | Puan kabul edilen cevabı doğru sayar |
| 15.6 | Ertesi gün (ya da Ek A ile) aynı kelimede aynı eşanlamı yaz | Doğrudan "Doğru!" (kabul listesine eklendi, yapay zekâya yeniden sorulmaz) |
| 15.7 | Günlük testte belirsiz cevaplar | Grup sınavıyla aynı akış |
| 15.8 | Tekrarda yazılı soruya belirsiz cevap | "…tekrar turu bitince yapay zekâ kontrol edecek"; ana tur bitince "Yazılı soruların kontrolü" listesi, "Devam" → reddedilenler "Bilemediklerin" turuna girer |
| 15.9 | Cümleler: 2 cümle yaz (biri doğru, biri hatalı: "She go to school every days") | "Cümlelerimi kontrol et (2)" düğmesi |
| 15.10 | Düğmeye bas | Tek seferde ikisi kontrol edilir: puan (1–5), "Kelime doğru kullanılmış / Dilbilgisi / Doğal" rozetleri, düzeltilmiş hal fark görünümüyle (silinen kırmızı üstü çizili, eklenen yeşil), Türkçe açıklama, hatalar; doğru cümleye "+5 XP"; düğme kaybolur |
| 15.11 | Sayfayı yenile | Geri bildirim duruyor; yeni cümle yazınca düğme "(1)" ile geri gelir |
| 15.12 | Uygunsuz içerikli bir cümle dene | Düzeltilmez; kibar "Bu cümle uygun değil" notu, XP yok |
| 15.13 | Ayarlar | Kullanım sayacı arttı |
| 15.14 | Yapay zekâyı kapat, sınavda yanlış cevap yaz | Eski davranış: "Yanlış" + "Aslında doğruydu"; kontrol ekranı yok; Cümlelerde düğme yok |
| 15.15 | (Bilgisayarda, `npm run dev`, `+test`) Tarayıcı geliştirici araçlarında `ef-ai-mock=fail` çerezi ekle, yapay zekâ açıkken sınavı bitir | "Yapay zekâ şu an kontrol edemedi, yarın tekrar dene…"; belirsizler yanlış, itiraz çalışıyor, Kaydet çalışıyor. Sonra çerezi sil |

## 16. Aşama 2 — Günlük yazı ve hata defteri (`+test` hesabı)

Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun. Her geri bildirim, konu önerisi ve alıştırma 1 istek harcar.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 16.1 | Çalış menüsü | "Kelime çalışması" ve "Yazma" bölümleri; Günlük yazı ve Hata defteri bağlantıları |
| 16.2 | Bugün ekranı | Listede "Günlük yazı", yanında "isteğe bağlı"; Çarşamba ve Cumartesi (hata defteri boş değilse) "Hata tekrarı" da |
| 16.3 | Günlük yazı → metne 20 kelime yaz | Sayaç anlık artar; "Görev için 30 kelime daha" |
| 16.4 | Telefonda yazarken uygulamayı kapat/arka plana at, sonra aç | Taslak geri gelir: "Kaldığın taslak geri yüklendi." |
| 16.5 | "Konu öner" | Bir konu ve kaynağı ("yapay zekâdan"); "Başlık yap" başlığa yazar. Yapay zekâ kapalıyken "hazır listeden" |
| 16.6 | "Yapay zekâya gönder" anahtarının yanı | Kişisel bilgi uyarısı görünür |
| 16.7 | Anahtarı kapat, 50+ kelimeyle "Kaydet" | Yazı sayfası: "Kaydedildi. +30 XP", geri bildirim yok, "Bu yazı yapay zekâya gönderilmedi."; Ayarlar'da kullanım sayacı artmadı; Bugün'de Günlük yazı "Tamamlandı" |
| 16.8 | Aynı yazıda "Yapay zekâya gönder ve geri bildirim al" | Öğretmen notu, düzeltilmiş metin fark görünümüyle (silinen kırmızı üstü çizili, eklenen yeşil), 3–5 hata Türkçe kuralıyla, varsa daha iyi kelime önerileri |
| 16.9 | 150 kelimeyi geçen yeni yazı, anahtar açık | Ek olarak dört kriterli tahmini band ve sarı "Resmi değildir — yalnızca tahmin" etiketi |
| 16.10 | Uygunsuz içerikli kısa bir metin dene | Düzeltilmez, kibar not |
| 16.11 | Geçmiş yazılar | Tarih, kelime sayısı, "geri bildirim var / gönderilmedi" etiketi; tıklayınca yazı açılır |
| 16.12 | Hata defteri | Cümle ve yazı hataları; en sık görülen üstte, "N kez"; kategori çipleriyle süzme |
| 16.13 | Aynı hatayı başka bir yazıda tekrar yap ve gönder | Aynı satırın sayısı artar (yeni satır açılmaz) |
| 16.14 | "Hatalarımdan çalış" → "Alıştırmayı başlat" | 8 soru (boşluk doldurma / düzeltme); cevap → anında Doğru / Neredeyse / Yanlış, yanlışta doğrusu ve fark görünümü; Enter ile sonraki |
| 16.15 | Sayfayı yenile (alıştırmanın ortasında) | Aynı sorudan devam; yeni istek harcanmaz |
| 16.16 | Sonuç → itiraz → Kaydet | "Kaydedildi. +N XP" (doğru başına 3, günün ilk alıştırmasında +20); Bugün'de Hata tekrarı "Tamamlandı" |
| 16.17 | Yapay zekâyı kapat, "Yeni alıştırma" | Kendi hatalı cümlelerin: "Bu cümlede hata var. Düzeltip yeniden yaz" |
| 16.18 | Ayarlar → Zorunlu görevler | Günlük yazı ve Hata tekrarı seçilebilir; Hata tekrarı seçiliyken Pazartesi günü yine tamamlanabilir |
| 16.19 | Ben → Verilerimi indir | JSON'da `error_log` ve `journal_entries` var |

## 17. Aşama 3 — Kitaplık ve okuyucu (`+test` hesabı)

Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun. Sözlükte listede olmayan her kelime ve her özet kontrolü 1 istek harcar (sözlük günde en fazla 40). Kendi EPUB/PDF'in yoksa önce "Önerilen kitaplar"dan birini içe aktar.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 17.1 | Alt menü → Kitaplık | Depolama göstergesi ("Sunucuda x MB / 1.024 MB"), Kitaplarım, Kitap ekle, Gutenberg'den içe aktar, Önerilen kitaplar (seviye etiketi ve tür; kapsama yok) |
| 17.2 | Önerilen kitaplardan biri → "İçe aktar" (yayındaki adreste dene; bu bilgisayardan gutenberg.org'a erişilemiyor) | "Kitap içe aktarıldı."; kitap listede, birkaç saniye sonra "Tahmini kapsama: %N" (%95+ ise yeşil "sana uygun"); öneride "Kitaplığında" |
| 17.3 | Aynı kitabı numarasıyla yeniden içe aktar | "Bu kitap zaten kitaplığında." |
| 17.4 | Gutenberg numarası alanına `abc` yaz | "Geçerli bir kitap numarası yaz." |
| 17.5 | Kendi EPUB dosyanı yükle | "Kitap eklendi."; başlık/yazar dosyadan; depolama göstergesi arttı |
| 17.6 | 50 MB'tan büyük dosya (sunucuya) | "Dosya çok büyük…"; "Sadece bu cihazda sakla" işaretliyse yüklenir (200 MB'a kadar) ve göstergeye eklenmez |
| 17.7 | "Oku" | Kitap kaldığı yerden açılır; telefonda ekranın sol/sağ kenarına dokununca sayfa çevrilir; alttaki ← → düğmeleri; bilgisayarda klavyede ← → |
| 17.8 | Bir kelimeye dokun (listede olan, ör. "house") | Alttan pencere: "Kelime bankandan", anlamlar, cümle; "Dinle" telaffuz eder |
| 17.9 | Listede olmayan bir kelimeye dokun | "Yapay zekâdan": bağlamdaki Türkçe anlam önce, kısa İngilizce tanım, cümlenin Türkçesi. Ayarlar'da kullanım +1 |
| 17.10 | Aynı kelimeye tekrar dokun | "Önbellekten"; kullanım sayacı artmaz |
| 17.11 | "Desteme ekle" (listede olmayan kelime) | "Destene eklendi…"; Kelimeler → kaynak "Kitap" süzgecinde görünür, örnek cümle kitaptaki cümle; ertesi gün yeni kelimelerin başında |
| 17.12 | "Desteme ekle" (listede olan, hiç çalışmadığın kelime) | "Öne alındı…"; ertesi gün yeni kelimelerin başında (Ek A ile dene) |
| 17.13 | "Desteme ekle" (öğrenmekte olduğun kelime) | "Bu kelime zaten destende." |
| 17.14 | A− / A+ ve ☾/☀ | Yazı boyutu ve tema değişir; başka bir kitabı açınca da aynı (ortak ayar); sayfayı yenileyince korunur |
| 17.15 | Bir bölümün sonundan sonraki sayfaya geç | "Bölüm bitti. 2–3 cümleyle özetlemek ister misin?" → "Özetle" → özet yaz → "Kontrol et" |
| 17.16 | Özet geri bildirimi | "Bölümü anlamışsın" ya da eksik uyarısı, Türkçe not, düzeltilmiş hali fark görünümüyle, hatalar; Hata defterinde kaynak "okuma özeti" |
| 17.17 | 15 dakika oku (sayfayı çevir, dokun) | Üstte "Bugün n/15 dk" her dakika artar; 60 sn hiçbir şeye dokunmazsan ya da sekmeyi değiştirirsen sayaç durur. Bugün'de "Okuma (15 dk)" 15'te "Tamamlandı"; XP dakika başına +1 (günde en fazla 60) |
| 17.18 | Ayarlar → Zorunlu görevler | "Okuma (15 dk)" seçilebilir; varsayılan isteğe bağlı |
| 17.19 | Kitabı sona kadar oku (%98) | "Tebrikler, kitabı bitirdin!"; "İlk kitap" rozeti bildirimi; kitaplıkta "Bitti" |
| 17.20 | Kitabı ikinci kez aç (aynı cihaz) | Hızlı açılır; dosya yeniden indirilmez (tarayıcı geliştirici araçlarında Ağ sekmesinde `storage/v1/object` isteği yok) |
| 17.21 | Aynı sunucu kitabını başka cihazda aç | Bir kez indirilir; ilerleme (konum) cihazlar arasında ortak |
| 17.22 | "Sadece bu cihazda" kitabı başka cihazda | Listede "Dosyası başka bir cihazda", "Oku" yok |
| 17.23 | PDF yükle ve oku | Sayfa sayfa; "Sayfa n/N"; kelimeye dokununca sözlük; koyu temada renkler ters |
| 17.24 | Sil → "Evet, sil" | Kitap listeden kalkar, depolama göstergesi azalır |
| 17.25 | Ben → Verilerimi indir | JSON'da `books`, `reading_sessions`, `word_lookups` var (dosyaların kendisi yok) |

## 18. Aşama 3 — Videolar (`+test` hesabı)

Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun. "Ne öğrendin?" kontrolü ve konu önerisi 1'er istek harcar (konu önerisi günde en fazla bir kez); videodan kelime aramak sözlükle aynı (günde en fazla 40).

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 18.1 | Alt menü → Kitaplık → üstte "Videolar" sekmesi | Videolar sayfası açılır; alt menüde Kitaplık seçili kalır; "Kitaplar" sekmesiyle geri dönülür |
| 18.2 | Seviye ve konu filtresi (ör. B1, sonra "Yapay zekâ") | Liste süzülür; adres `/videos?level=B1&topic=ai` olur; "Hepsi" filtreyi kaldırır; telefonda yatay kaydırma yok |
| 18.3 | "6 Minute English" → "İzle" | Oynatıcı açılır ve video telefonda **sayfanın içinde** oynar (tam ekrana kendiliğinden atlamaz); "Error 153" ya da "Video kullanılamıyor" görünmez |
| 18.4 | Bir kanal (ör. TED-Ed) → "İzle" | Kanalın son videoları oynatma listesi olarak açılır |
| 18.5 | "YouTube bağlantısı ekle" → `https://vimeo.com/1` | "Yalnızca youtube.com ve youtu.be bağlantıları kabul edilir." |
| 18.6 | YouTube uygulamasından "Paylaş → Bağlantıyı kopyala" ile bir video bağlantısı yapıştır (youtu.be) | Video eklenir, başlık YouTube'dan gelir, izleme sayfası açılır; aynı bağlantı yeniden eklenince "Bu video zaten listende." |
| 18.7 | Bir oynatma listesi bağlantısı (`youtube.com/playlist?list=…`) ekle | Liste oynatıcıda açılır |
| 18.8 | "Ne öğrendin?" → 2–3 cümle yaz (bilerek bir hata yap: "a elephant") → "Kaydet ve kontrol et" | "Dinleme görevi tamamlandı, +20 XP."; Türkçe yorum, düzeltilmiş hali fark görünümüyle, hatalar; Hata defterinde kaynak "video" |
| 18.9 | Aynı gün ikinci bir videoda "Ne öğrendin?" | Kaydedilir ve kontrol edilir; XP yeniden verilmez ("Dinleme görevi tamamlandı.") |
| 18.10 | Tek kısa cümle yaz (15 kelimeden az) | "Kaydedildi. Dinleme görevi için en az 2 cümle ve 15 kelime yaz." |
| 18.11 | Yapay zekâ kapalıyken "Ne öğrendin?" | Yazı kaydedilir, görev tamamlanır; "Yapay zekâ kapalı; yazın kaydedildi ama kontrol edilmedi." |
| 18.12 | Sayfayı yenile | Son yazdığın ve geri bildirimi görünür |
| 18.13 | "Videodan kelime ekle" → listede olmayan bir kelime + cümle → "Anlamını bul" → "Desteme ekle" | Sözlük penceresi (okuyucudakiyle aynı); "Destene eklendi…"; Kelimeler → kaynak "Video" süzgecinde görünür; ertesi gün yeni kelimelerin başında |
| 18.14 | Listede olan, çalışmadığın kelime (ör. "house") → "Desteme ekle" | "Öne alındı…" |
| 18.15 | Bugün ekranı | "Dinleme" görevi "Tamamlandı" ve "isteğe bağlı"; Ayarlar → Zorunlu görevler'de "Dinleme" seçilebilir |
| 18.16 | "Bu hafta çalışman gereken 3 konu" → "Konu öner" | 3 konu, her birinde Türkçe gerekçe ve "YouTube'da ara: …" bağlantısı; bağlantı YouTube **arama sonuçlarını** açar (belirli bir video değil) |
| 18.17 | Sayfayı yenile / başka gün aç | Aynı gün aynı konular (yeni istek yok, kullanım sayacı artmaz); ertesi gün düğme yeniden çıkar |
| 18.18 | Kendi videon → "Sil" | Listeden kalkar |
| 18.19 | Ben → Verilerimi indir | JSON'da `videos` ve `video_topics` var |

## 19. Aşama 4 — IELTS Writing (`+test` hesabı)

Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun. Task 1 başlatmak 1 istek (veri geçersizse en fazla 2), "Yapay zekâ konu üretsin" 1 istek, her geri bildirim 1 istek harcar. Bandların hepsi **tahminidir**.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 19.1 | Ben → "IELTS'e kalan" | Tarih ayarlanmadıysa "Tarih belirle" bağlantısı; dokununca IELTS ekranı açılır, alt menüde Çalış seçili |
| 19.2 | Çalış → "IELTS" grubu | IELTS ana ekranı, Writing Task 1 ve Writing Task 2 bağlantıları |
| 19.3 | IELTS → "Tarih belirle" → tarih + hedef band (ör. 6,5) → Kaydet | "Sınava N gün", "Hedef band: 6,5"; Ben'deki sayaç da aynı gün sayısını gösterir. Tarihi silip kaydedince yeniden "Tarih belirle" |
| 19.4 | Writing Task 1 → "Başla" | Bir soru ve uygulamanın çizdiği grafik (sütun, çizgi, pasta ya da tablo); başlık, eksen adları, birim, lejant; "Verileri tablo olarak göster" ile sayılar; telefonda yatay kaydırma yok |
| 19.5 | Grafikte bir sütuna/noktaya fareyle gel (bilgisayar) | Seri, kategori ve değer görünür |
| 19.6 | Yanıt yaz | Üst çubukta kalan süre (20:00'dan geri) ve kelime sayacı; 150'ye ulaşınca sayaç yeşil |
| 19.7 | **Telefonda** yazı alanına dokun, klavye açıkken yazmaya devam et, sayfayı aşağı kaydır | Zamanlayıcı ve kelime sayacı ekranın üstünde görünür kalır; alt menü gizlenir |
| 19.8 | Sayaç kuralı: `well-known`, `2,500`, `25%`, `don't`, tek başına `-` yaz | Her biri 1 kelime, tek başına tire 0 |
| 19.9 | Yazarken sekmeyi kapat (ya da telefonda uygulamayı kapat), sonra aynı göreve dön | Aynı konu, aynı grafik, yazdığın metin ve geçen süre geri gelir (sayfa kapalıyken süre ilerlemez) |
| 19.10 | Süre dolana kadar bekle (ya da Task 1'de 20 dk geçir) | Yazma kilitlenmez; sarı "Süre aşıldı +X dk"; kaydedince denemede ve geçmişte aşım görünür |
| 19.11 | 150+ kelimeyle "Kaydet ve geri bildirim al" | "Kaydedildi. +30 XP (Günlük yazı görevi tamamlandı)" (günlük yazı bugün yazılmadıysa); tahmini görev bandı + "Tahmini, resmi değildir"; dört kriter (Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy) her biri band + Türkçe gerekçe + öneri |
| 19.12 | Görev bandını kontrol et | Dört kriterin ortalaması 0,5'e **aşağı** yuvarlanmış (ör. 7 / 7 / 6,5 / 6,5 → 6,5) |
| 19.13 | "Geliştirilmiş paragraf" | Yalnızca bir paragraf, fark görünümüyle (silinen kırmızı, eklenen yeşil); metnin tamamı yeniden yazılmamış |
| 19.14 | Hata defteri | Bulunan hatalar kaynak "IELTS yazma" ile listede |
| 19.15 | Bugün ekranı | "Günlük yazı" görevi tamamlandı; aynı gün ikinci IELTS ya da günlük yazı XP getirmez |
| 19.16 | Writing Task 2 → "Başla (hazır konu)" | Hazır konulardan biri, türüyle (ör. "Sorun ve çözüm"); 40 dk, en az 250 kelime |
| 19.17 | Task 2 → "Bu konuyu bırak" (iki kez) → "Yapay zekâ konu üretsin" | Yeni, özgün bir soru; etiket "Yapay zekâ konusu" |
| 19.18 | Ayarlar → yapay zekâyı kapat → Task 1 başlat ve kaydet | Grafik yerel bankadan gelir; yanıt kaydedilir; denemede "Yapay zekâ kapalı…" notu, geri bildirim yok |
| 19.19 | Yapay zekâyı aç → o denemede "Geri bildirim iste" | Geri bildirim gelir (kota dolunca kaydedilen denemeler için de aynı düğme) |
| 19.20 | IELTS ana ekranı | Deneme geçmişi (tür, tarih, kelime, süre, band ya da "Geri bildirim yok"); band grafiğinde noktalar (Task 1 daire, Task 2 kare) ve kesikli hedef çizgisi; "Grafiğin verileri" tablosu |
| 19.21 | Koyu temada grafikler | Renkler ve yazılar okunur |
| 19.22 | Ben → Verilerimi indir | JSON'da `ielts_attempts` var |

## 20. Aşama 4 — Speaking, 4/3/2, Reading ve Listening (`+test` hesabı)

Mikrofon yalnızca HTTPS'te çalışır: telefonda **Vercel adresinden** (https://…) dene; `dev:lan` (http) adresinde mikrofon açılmaz ve ekran bunu Türkçe söyler. Bilgisayarda `http://localhost:3000` de olur. Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun. Speaking değerlendirmesi 1 istek (bölümün bütün kayıtları tek istekte), 4/3/2 1 istek, Reading/Listening üretimi 1 istek (içerik geçersizse en fazla 2). Bandlar **tahminidir**.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 20.1 | Ayarlar → Yapay zekâ bölümü | Kısa not: ses kayıtları Google Gemini'ye gönderilir, kişisel bilgi söyleme, ses sunucuya kaydedilmez |
| 20.2 | **iPhone Safari (Vercel adresi)**: IELTS → Speaking → Part 1 → "Başla (hazır konu)" → "Kaydı başlat" | Mikrofon izni sorulur; kırmızı "Kaydediliyor" ve geri sayım |
| 20.3 | İzni reddet (ya da Ayarlar → Safari → Mikrofon → Reddet) ve yeniden dene | Türkçe açıklama: iPhone'da Ayarlar → Safari → Mikrofon yolu |
| 20.4 | İzin ver, 4 soruyu kaydet; her kayıttan sonra oynatıcıda dinle | Kendi sesin duyulur; "Yeniden kaydet" ve "Sonraki soru" çalışır |
| 20.5 | "Gönder ve değerlendir" (ilk kez) | Bilgi notu çıkar ("Ses kaydın değerlendirme için Google Gemini'ye gönderilir…"); "Anladım, gönder" |
| 20.6 | Sonuç sayfası | 4 transkript (söylediklerinle uyumlu, her soru ayrı), tahmini görev bandı ve dört kriter (gerekçe + öneri), "Tahmini, resmi değildir", hatalar; "Kayıt bu cihazda duruyor" ve 4 oynatıcı |
| 20.7 | Bir Speaking denemesi daha gönder | Bilgi notu **bir daha çıkmaz** |
| 20.8 | Aynı denemeyi bilgisayarda aç | Transkript ve geri bildirim görünür; ses yok: "Ses yalnızca kaydedildiği cihazda…" |
| 20.9 | Part 2: kart, 1 dk hazırlık (not yaz), 2 dk konuş, sona kadar konuş | Hazırlık bitince konuşmaya geçer, notlar görünür kalır; 2 dk dolunca kayıt kendiliğinden durur ("Süre doldu…") |
| 20.10 | Part 2 sonucunda "Aynı kartla Part 3'e geç" | Aynı kartın 4 tartışma sorusu; kaydet ve değerlendir |
| 20.11 | Bugün ekranı | "Konuşma" görevi (isteğe bağlı): toplam 2 dk konuşunca Tamamlandı, bir kez +30 XP |
| 20.12 | Ben → Rozetler | "İlk IELTS denemesi" kazanılmış (önceki Writing denemeleri de sayılır) |
| 20.13 | Hata defteri | Konuşmadaki hatalar "konuşma" kaynağıyla |
| 20.14 | 4/3/2: hazır konu ya da kendi konun → 3 tur (4, 3, 2 dk) | Her tur süresi dolunca durur; sonuçta tabloda kelime/dk ve tekrar oranı (artış/azalış), kısa yorum, 3 transkript |
| 20.14b | 4/3/2'yi **iPhone Safari'de** sonuna kadar (toplam 9 dk) konuş ve gönder | Değerlendirme gelir. "Kayıtlar çok büyük" uyarısı çıkarsa not al: Safari hedef bit hızına uymuyor olabilir; SPEC 9.3'teki "4 MB'ı geçerse ayrı isteklerle gönder" kuralı henüz kodda yok |
| 20.15 | Chrome (bilgisayar) ile Part 1 | Kayıt ve değerlendirme iPhone'daki gibi çalışır |
| 20.16 | Yapay zekâyı kapat → Speaking Part 1 (Chrome) | Uyarı: tarayıcının konuşma tanımasıyla yalnızca transkript; kayıt sırasında canlı transkript; sonuçta band yok |
| 20.17 | Aynısını iPhone Safari'de | Konuşma tanıma destekleniyorsa transkript, desteklenmiyorsa bunu açıkça söyleyen uyarı; kayıt yine kaydedilir |
| 20.18 | Yapay zekâyı aç → kapalıyken kaydedilen denemede "Değerlendirme iste" (aynı cihazda) | Ses cihazdan gönderilir, geri bildirim gelir |
| 20.19 | IELTS → Reading alıştırması → Başla | "Alıştırmadır, gerçek sınav değildir" etiketi; British Council bağlantısı yeni sekmede IELTS Ready sayfasını açar; 5 paragraf (A–E), 10 soru |
| 20.20 | Cevapla ve gönder | Puan (ör. 7 / 10), her soruda cevabın ve yanlışsa doğrusu; band yok |
| 20.21 | Listening alıştırması → "Dinle" (iPhone'da sesi aç) | Metin İngilizce okunur (iki konuşmacıda mümkünse iki ses); Duraklat / Devam et çalışır; metin sayfada görünmez |
| 20.22 | Cevapları gönder | Puan ve konuşma metni görünür |
| 20.23 | IELTS ana ekranı | Geçmişte bütün türler (Speaking süresi, Reading/Listening puanı); band grafiğinde Writing ve Speaking ayrı çizgi ve renk |
| 20.24 | IELTS sayfalarında alt menü (iPhone) | Her zaman Çalış seçili; Ben → IELTS sayacı → IELTS'te de Çalış seçili |
| 20.25 | Speaking ve Reading ekranları 360 px genişlikte | Yatay kaydırma yok |

## 21. Her yerde sözlük — dokununca anlam (`+test` hesabı, SPEC 5.10)

Ayarlar → "Yapay zekâ özellikleri açık" işaretli olsun (bankada olmayan kelime günde en fazla 40 istek). Önce **iPhone Safari (Vercel adresi)**, sonra bilgisayarda Chrome. Otomatik testler WebKit'te konum hesabını taklit etmek zorunda kaldı (Windows ekran ölçeği); gerçek iPhone'daki dokunuş yalnızca burada doğrulanır.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 21.1 | **iPhone**: Kitaplık → EPUB kitap → paragrafın ortasındaki bir kelimeye tek dokun | Alttan sözlük kartı açılır: kelime, anlam, kaynak (Kelime bankandan / Önbellekten / Yapay zekâdan), cümle |
| 21.2 | Aynı sayfada satır başındaki ve sonundaki kelimelere dokun | Kart açılır (sayfa çevrilmez); ekranın en kenarına (kenar boşluğu) dokununca sayfa çevrilir |
| 21.3 | **iPhone**: PDF kitapta kelimeye dokun | Kart açılır |
| 21.4 | Okuyucuda parmağını kaydırarak sayfa çevir; uzun basıp metin seç | Kart açılmaz; sayfa çevrilir / metin seçilir |
| 21.5 | Kartı 360 px genişlikte (küçük iPhone ya da ekranı daralt) aç, uzun cümleli bir kelime seç | Kart ekrana sığar, üstten taşmaz, içi kayar; alt menünün üstünde durur |
| 21.6 | Yeni kelimeler → kartı çevir → örnek cümlede bir kelimeye dokun | Kart açılır; kelime kartı geri dönmez. Çevirmeden önce dokunmak kartı çevirir |
| 21.7 | Cümleler → hedef kelimeye ve örnek cümleye dokun; kendi kaydettiğin cümlede bir kelimeye dokun | Kart açılır; yazı kutusuna dokununca klavye açılır, kart açılmaz |
| 21.8 | Yapay zekâ kontrolünden sonra düzeltilmiş cümlede (yeşil) bir kelimeye dokun | Kart açılır; cümle alanında silinen (kırmızı) kelimeler yok |
| 21.9 | Günlük yazı geri bildirimi (düzeltme, hatalar, daha iyi kelimeler) ve yazının kendisi | Dokununca kart; Türkçe açıklamalara dokununca açılmaz |
| 21.10 | Hata defteri: original / corrected / örnek | Kart açılır |
| 21.11 | **Günlük test** ve grup sınavı: İngilizce soru kelimesine cevaptan ÖNCE dokun | Hiçbir şey açılmaz. Cevapladıktan sonra soru kelimesi ve "Doğrusu" kelimesi dokunulabilir |
| 21.12 | Hatalarımdan çalış: soruya cevaptan önce dokun; cevapladıktan sonra dokun | Önce açılmaz, sonra açılır |
| 21.13 | IELTS Reading: gönderimden önce metne dokun; soruya ve şıklara dokun | Metinde kart açılır; sorularda açılmaz. Gönderdikten sonra sonuç sayfasında sorular, cevaplar ve metin açılır |
| 21.14 | Listening: gönderimden önce yedek metin (`Metni göster`) ve sorular; gönderdikten sonra konuşma metni | Önce açılmaz, sonuçta açılır |
| 21.15 | IELTS Writing: soru metni ve Task 1 grafik başlığı/lejantı; geri bildirim | Kart açılır |
| 21.16 | Speaking: konu, kart maddeleri, soru, transkriptler, sonuç sayfası | Kart açılır; kayıt sırasındaki canlı transkriptte açılmaz |
| 21.17 | Video sayfası: başlık ve "Ne öğrendin" geri bildirimi | Kart açılır |
| 21.18 | Seviye tespiti listesinde kelimeye dokun | Açılmaz (bilerek kapalı) |
| 21.19 | Listede olmayan bir kelimede (ör. kendi cümlendeki uydurma kelime) "Desteme ekle" | "Destene eklendi."; Kelimeler → kaynak "Elle eklenen" filtresinde görünür. Listede olan, çalışılmamış kelimede "Öne alındı."; kelime detayında notta "📝 Cümle: …" |
| 21.20 | Bilgisayarda: metni fareyle sürükleyip seç | Kart açılmaz, metin seçilir; seçili metnin üstüne tek tıklayınca kart açılır |

## 22. Seviye tespitine devam (SPEC 5.2)

22.1–22.3 **gerçek hesabınla** doğal kullanım (kaldığın yerden devam); 22.4–22.7 `+test` hesabıyla.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 22.1 | Gerçek hesap → Bugün | Küçük "Seviye tespitine devam et (2/Y)" kartı (1. ve 2. sayfadaki 86 işaretin duruyor) |
| 22.2 | Karta dokun | 3. sayfa açılır; 1. ve 2. sayfaya geri dönünce eski "Biliyorum"ların seçili |
| 22.3 | Kelimeler ve Ben sayfaları | "Seviye tespiti (X/Y) · Devam et" girişi |
| 22.4 | `+test`: bir kelimeyi işaretle, yarım saniye bekle | "Kaydedildi" yazısı |
| 22.5 | İşaretledikten hemen sonra uygulamayı kapat (ana ekrana dön, yukarı kaydırıp kapat), tekrar aç | İşaret duruyor, kart aynı sayfadan devam ettiriyor |
| 22.6 | Sayfanın ortasında "Bugün'e dön" | Onay sorulmaz, işaretler kayıtlı |
| 22.7 | Son sayfada "Bitir" | Bugün kartı kaybolur; Kelimeler/Ben'de "Seviye tespiti tamamlandı · Yeniden yap"; yeniden yapınca 1. sayfa, işaretler seçili |

## 23. Yapay zekâ hata sebepleri (SPEC 3, 7.1)

23.1 **gerçek hesabınla** (yayındaki doğrulama, tek istek); 23.2–23.4 `+test` hesabıyla.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 23.1 | Yayında bir yapay zekâ işlemi: Cümleler → "Cümlelerimi kontrol et" (ya da sınav sonunda belirsiz cevap) | Ya geri bildirim gelir ya da sebebi söyleyen Türkçe mesaj ("Google'ın günlük ücretsiz kotası doldu…", "model şu an çok yoğun…", "bağlantı koptu…", "ayarlarında sorun var…"). Sonucu Claude'a söyle; Claude kaydı okuyup kesin sebebi bulur |
| 23.2 | Ayarlar → Yapay zekâ bölümü | "Uygulamanın günlük sınırı: X / 150 deneme" ve Google kotasının ayrı olduğunu anlatan not |
| 23.3 | Bugün bir yapay zekâ hatası olduysa Ayarlar'a bak | "Bugünkü son yapay zekâ hatası (16:33): Google kotası doldu" gibi bir satır |
| 23.4 | Telefonda (360 px) hata mesajları | Mesaj taşmadan satır kırar, uyarı rengi (sarı) |
| 23.5 | Google faturalandırmayı kapattıysa (2026-12-05 durumu) bir yapay zekâ işlemi yap | "Google bu yapay zekâ API projesini kısıtladı…" mesajı; Ayarlar'da "Google API projesini kısıtladı" |

## 24. "Çok kolay, bir daha sorma" ve Geri al (SPEC 5.2b)

24.1 **gerçek hesabınla** doğal kullanım (gerçekten kolay gelen kelimede); 24.2–24.7 `+test` hesabıyla.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 24.1 | Yeni kelime kartında gerçekten bildiğin bir kelimede "Çok kolay, bir daha sorma" | Altta "“kelime” artık sorulmayacak · Geri al" bildirimi; grupta yerine yeni kelime gelir |
| 24.2 | Bildirimde "Geri al" | Kelime aynı gruba geri gelir, yerine gelen kelime çıkar |
| 24.3 | Grup sınavında ya da günlük testte cevaptan sonra "Çok kolay" | Puan değişmez; kelime sonda tekrar sorulmaz, ertesi gün tekrarda gelmez |
| 24.4 | Ertesi gün tekrarda kartı çevir → "Çok kolay" → "Geri al" | Kart çıkar ("1/N-1"), geri alınca aynı yere döner |
| 24.5 | Kelimeler → durum "Zaten biliyordum" → kelime | "Çok kolay olarak işaretledin (tarih)" ve "Geri al (önceki duruma döndür)"; basınca kelime eski durumuna döner |
| 24.6 | Telefonda (360 px) bildirim | Ekrana sığar, alt menünün üstünde durur, "Geri al" kolay basılır |
| 24.7 | Bildirim 6 sn sonra | Kendiliğinden kapanır; "×" ile de kapanır |

## 25. Hızlı kontrol önerisi (SPEC 5.2a, `+test` hesabı)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 25.1 | Seviye tespiti bitmemişken son yeni kelimelerin çoğuna "Çok kolay" de | Hızlı kontrol kartı çıkmaz; "Seviye tespitine devam et" kartı durur |
| 25.2 | Seviye tespiti bitmişken son 16 kelimenin en az 10'una "Çok kolay" de, Bugün'e dön | "Son kelimelerin çoğu kolay geldi" kartı: "Başla / Şimdi değil" |
| 25.3 | "Başla" → 20 kelime → bildiklerini işaretle → "Kaydet" | "20 kelimeden X tanesini biliyorsun"; X ≥ 16 ise "20 kelime daha?" |
| 25.4 | Bir turda 8'den az bil | "Bir süre bu öneriyi göstermeyeceğiz"; kart 7 gün çıkmaz |
| 25.5 | Karttaki "Şimdi değil" | Kart kaybolur, 3 gün çıkmaz |

## 26. Zor kelimeler daha sık (SPEC 5.3, 5.4, 5.5, 5.11)

26.1–26.2 **gerçek hesabınla** doğal kullanım; 26.3 `+test` hesabıyla.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 26.1 | Grup sınavında ya da günlük testte birkaç yanlış yap | Son sorudan sonra "Yanlışları bir daha soralım · tur 1/2"; puan yalnızca ilk cevaplardan; "Atla" ile sonuç ekranına geçilir |
| 26.2 | Birkaç gün boyunca günlük testin ek kelimeleri | Sık yanlış yaptığın kelimeler daha sık gelir; iyi bildiklerin seyrek |
| 26.3 | Tekrar kartlarında yazılı soru | Her 5 kartta bir; çoğunlukla en zorlandığın kart yazılı sorulur |

## 27. AP-1 — AP Computer Science A (`+test` hesabı, docs/AP_SPEC.md)

Otomatik test (`e2e/ap.dev.spec.ts`, masaüstü + iPhone) bunların hepsini `+e2e` hesabıyla yapıyor; burada gerçek telefonda görünüm ve his için. 27.8 yalnızca senin yapabileceğin bir doğrulama.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 27.1 | Bugün ekranı | "AP kaydını tamamla" kartı (son gün 4 Mart 2027, 279 dolar, Prometric bağlantısı); görev listesinde "AP · isteğe bağlı" |
| 27.2 | Çalış → AP sınavları → AP ana ekranı | "Sınava N gün", 12 Mayıs 2027 · Session 2, bu haftanın ünitesi, haftalık plan (son 4 hafta deneme), ünite ilerlemesi, en altta "Son doğrulama: 5 Aralık 2026" |
| 27.3 | AP kavram kartları: çevir, Bilemedim / Bildim | Günde 5 yeni kart (Ayarlar → AP sınavları'ndan değişir); kod bloğu eşaralıklı ve renkli, telefonda kendi içinde yana kayar, sayfa kaymaz; koda dokununca sözlük açılmaz, açıklamaya dokununca açılır |
| 27.4 | AP pratik: Ünite 1, 10 soru; bir soruyu bilerek yanlış yap | Cevaptan önce soru metnine dokununca sözlük açılmaz; "Kontrol et" sonrası doğru şık yeşil, yanlış seçim kırmızı, Türkçe açıklama (dokununca sözlük açılır); sonda yalnızca yanlış soru "Tekrar turu 1 · puana girmez" olarak gelir; sonuç "10 sorudan 9 doğru" |
| 27.5 | Pratiğin ortasında sayfayı yenile | Aynı sorudan devam eder |
| 27.6 | Bugün ekranı (pratikten sonra) | AP görevi "Tamamlandı" (vadesi gelen AP kartı yoksa) |
| 27.7 | Yanlışlarım: ünite sekmeleri, "Yanlışlardan pratik başlat" | Yanlış soru listede; başka ünite sekmesinde "yanlış soru yok"; yalnızca yanlışlardan oturum açılır, doğru cevaplayınca listeden düşer |
| 27.8 | **Bluebook editörü:** Bluebook'u indir, AP Computer Science A test preview'ını aç, açık uçlu soru (FRQ) editörünü incele | Sözdizimi renklendirmesi var mı, otomatik girinti var mı, başka yardım (otomatik tamamlama, parantez kapatma) var mı? Sonucu bana bildir; AP_SPEC'teki "DOĞRULANMADI" notu kaynağı "Bluebook test preview, kullanıcı gözlemi, <tarih>" olarak güncellenecek |
| 27.9 | AP kaynakları | Her bağlantıda "Resmi" ya da "Yardımcı" etiketi; 2023–2025 FRQ'ları için "yeni biçimle tam uyumlu değil" notu; bağlantılar yeni sekmede açılır |
| 27.10 | AP ana ekranında "Kaydoldum" | Kart AP ekranından ve Bugün'den kalkar |
| 27.11 | Ayarlar → Verilerimi indir | JSON'da `ap_card_states`, `ap_attempts`, `ap_answers` var |

## 28. Almanca (`+test` hesabı, docs/DE_SPEC.md)

Otomatik testler (`e2e/german.dev.spec.ts` ve `e2e/german-leak.dev.spec.ts`, masaüstü + iPhone) bunları `+e2e` hesabıyla yapıyor. Burada gerçek telefonda görünüm, ses ve his kontrol edilir. Yapay zekâ gerekmez.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 28.1 | Bugün ekranı | Görev listesinde "Almanca" satırı, zorunlu (Ayarlar → Almanca'dan isteğe bağlı yapılabilir) |
| 28.2 | Çalış → Almanca | Bugünün görevi (yeni kelime / tekrar / alıştırma satırları), alıştırmalar, "Dersler ve daha fazlası", plan ve süre tahmini ("Goethe resmi sayfası…" notuyla) |
| 28.3 | Yeni kelimeler: kartı çevir, "Telaffuzu dinle" | Arka yüzde artikel renkli (der mavi, die kırmızı, das yeşil, yazıyla birlikte), çoğul / fiil biçimleri; telaffuz Almanca ses (yoksa Türkçe uyarı) |
| 28.4 | Kartta Almanca kelimeye dokun | Sözlük kartı Almanca kelimeyi gösterir; "yapay zekâ" adımı yok |
| 28.5 | Grup sınavı: "Tisch" yaz (artikelsiz), sonra "der tisch" | Artikelsiz yanlış; küçük harfli isim "neredeyse" + büyük harf uyarısı; "ae/oe/ue/ss" yazımı kabul |
| 28.6 | Artikel / Çoğul / Fiil çekimi alıştırmaları | 10 soru, her cevaptan sonra doğru cevap; sonda puan ve "Kaydedildi" |
| 28.7 | Görev bitince Almanca ana ekranı | "Biraz daha çalış": ek grup (yarın yükü tahmini notuyla), ek tekrar; günde en fazla 100 ek XP |
| 28.8 | Dilbilgisi dersleri → bir ders | Kural, tablo, örnekler (örneğe dokununca sözlük), Wiktionary / DW bağlantıları; alıştırmada soru metni sözlüğe kapalı, cevaptan sonra açıklama; sonda puan, listede "Tamamlandı · en iyi %…" |
| 28.9 | Yanlış yaptığın ders sorusu → Hata defteri | Kaynak "Almanca", kural metni dersin adıyla |
| 28.10 | Seviye tespiti: birkaç "Biliyorum", "Şimdilik bitir" | Almanca ana ekranında "Sayfa N/10'den devam et"; işaretlenen kelimeler yeni kelime olarak gelmez |
| 28.11 | Kaynaklar | DW Nicos Weg, DW Learn German (resmi), Wiktionary (yardımcı); yeni sekmede açılır |
| 28.12 | Kelimeler → EN \| DE | EN listesinde Almanca kelime yok; DE listesinde renkli artikeller |
| 28.13 | İngilizce Bugün / Tekrar / Kelimeler / Ben sayıları | Almanca çalıştıktan sonra İngilizce sayılar değişmez |
| 28.14 | Telefonda dar ekran (yatay kaydırma) | Hiçbir Almanca sayfası yana taşmaz; ders tablosu kendi içinde kayar |
| 28.15 | Ayarlar → Verilerimi indir | JSON'da `de_attempts`, `de_answers`, `de_lesson_progress` var |

## Ek A. Tarih kaydırma gerektirenler (bilgisayar, `npm run dev`, yalnızca `+test`)

Yayında geliştirici araçları yoktur. Bunlar bilgisayarda `npm run dev` ile, `http://localhost:3000`, `+test` hesabıyla yapılır. Ben → Geliştirici araçları. Otomatik testler (`npm run test:e2e:dev`) aynılarını yapıyor; burada gözle bakmak için.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| A.1 | Grup sınavından sonra "Tarihi 1 gün ileri al" | Bugün'de Tekrar sayacı (dünün kelimeleri); uyarı şeridi "tarih +1 gün" |
| A.2 | Tekrar'ı bitir, Ayarlar → Tekrar butonları "Dörtlü" | Again / Hard / Good / Easy, kısayollar 1–4 |
| A.3 | Zorunlu görev yalnızca Tekrar; 7 kez "1 gün ileri al" | Seri 7, dondurma hakkı 1/2, "7 günlük seri" rozeti |
| A.4 | "Gün sayısı" 2 → İleri al | Seri bozulmaz, hak 0/2, takvimde mavi gün |
| A.5 | Hak yokken bir gün daha kaçır | "Yeniden başlamak en önemli adım" kartı |
| A.6 | Pazar gününe gel | Haftalık rapor kartı (yedek hatırlatması dahil) |
| A.7 | Haftada 3+ gün kaçırıp Pazartesi | Günlük kelime sayısı önerisi; "Uygula" / "Şimdilik kalsın" |
| A.8 | Ayarlar → günlük yeni kelime 12, ertesi gün | 8 + 4'lük iki grup |
| A.9 | Bitince "Gerçek tarihe dön", ayarları eski hâline getir | — |

## Ek B. Bilgisayarda klavye kısayolları

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| B.1 | Kartta Space / 1 / 2 / ← / → / P | Çevir / Bilemedim / Bildim / önceki / sonraki / telaffuz |
| B.2 | Sınavda Enter | Gönder, sonra sonraki soru |
| B.3 | Tab ile gezin | Odak her zaman görünür |
