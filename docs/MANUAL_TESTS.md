# Elle denemeler

Bu listeyi İstem 8 bittikten sonra toplu olarak dene. Her görevde güncellenir. Otomatik testlerin (birim testleri, Playwright, `+e2e` otomasyon hesabı) zaten doğruladıkları da burada; elle denemenin amacı **gerçek telefonda** görünüm, his ve akışın doğru olduğunu görmek.

**Hazırlık**

- Denemeleri **yalnızca test kullanıcısıyla** yap (`ALLOWED_EMAILS` içindeki `+test` adresi; şifresini `npm run users` ile belirle). Gerçek hesabına dokunma.
- Bilgisayarda: `npm run dev`. Telefonda: aynı ağdayken `npm run dev:lan`, telefondan `http://<bilgisayar IP>:3000`.
- Tarih gerektiren adımlar için: Ben → Geliştirici araçları → "Tarihi 1 gün ileri al" / "Gerçek tarihe dön" / "Bugünü sıfırla".

Her satır: **ne denenecek** → **ne görülmeli**.

---

## 1. Giriş

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 1.1 | `/login`'de `+test` e-postası ve şifreyle gir | Bugün ekranı açılır |
| 1.2 | `ALLOWED_EMAILS` dışında bir e-postayla dene | "Bu uygulama özel…" mesajı, giriş yok |
| 1.3 | Yanlış şifre | "E-posta ya da şifre hatalı." |
| 1.4 | Ben → Çıkış yap, sonra `/` adresine git | `/login`'e yönlenir |

## 2. Bugün ekranı

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 2.1 | Bugün ekranını aç (telefon ve bilgisayar) | Seri, ilerleme halkası, XP, seviye ve 4 görev (Tekrar, Yeni kelimeler, Günlük test, Cümleler) |
| 2.2 | Yeni kelimeler bitmeden Günlük test satırına bak | "Kilitli", "Yeni kelimeler bitince açılır" |
| 2.3 | Vadesi gelen kart yokken Tekrar satırı | "Bugün kart yok", Tamamlandı |
| 2.4 | Bütün zorunlu görevleri bitir | Kutlama (konfeti, kapatılabilir), "Gün tamamlandı", seri +1 |
| 2.5 | Telefonda alt menü | Bugün · Çalış · Kelimeler · Kitaplık · Ben; sayfa sonundaki butonlar menünün altında kalmıyor |

## 3. Grup çalışması (Yeni kelimeler)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 3.1 | Bugün → Yeni kelimeler | "Grup 1/N", kartın ön yüzünde Türkçe anlam ve kelime türü |
| 3.2 | Karta dokun (telefon) / Space (bilgisayar) | Kart döner: İngilizce kelime, telaffuz butonu, örnek cümle; akıcı animasyon |
| 3.3 | Telaffuz butonu ya da P | Kelime seslendirilir (ayardaki aksanla) |
| 3.4 | Arka yüzde "Bildim" (2) | Kelime aktif listeden çıkar, sonraki turda gelmez; "Aktif x/8" azalır |
| 3.5 | Arka yüzde "Bilemedim" (1) | Kelime listede kalır, sonraki turda yine gelir |
| 3.6 | ← / → okları | Önceki / sonraki karta gidilir, döngü sonsuz |
| 3.7 | Yeni turda kartların sırası | Karışık (Ayarlar → "Her turda sırayı karıştır" kapalıysa aynı sıra) |
| 3.8 | Bütün kelimelere "Bildim" de | "Bu grubu bir daha çalışmak ister misin?" sorusu |
| 3.9 | "Evet, bir tur daha" | 8 kelimenin hepsi yeniden aktif, Tur 2 başlar |
| 3.10 | "Hayır, sınava geç" | Grup sınavı açılır |
| 3.11 | Bir kartta "Bunu zaten biliyorum" | Kelime gruptan çıkar, yerine kuyruktaki sıradaki kelime gelir |
| 3.12 | Çalışmanın ortasında sayfayı yenile / telefonu kilitle-aç | Kaldığın kart ve turdan devam |

## 4. Grup sınavı

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 4.1 | Sınavdaki sorulara bak | Karışık yön: yarısı "İngilizcesini yaz", yarısı "Türkçesini yaz"; kart çevirme yok |
| 4.2 | Doğru cevap yaz, Enter | Yeşil "Doğru!"; Enter ile sonraki soru |
| 4.3 | 5+ harfli kelimede tek harf hatası (ör. "becuase") | Sarı "Neredeyse — yazımına dikkat", doğru sayılır |
| 4.4 | Yanlış cevap | Kırmızı "Yanlış", "Doğrusu: …" |
| 4.5 | Türkçe karakterli cevap (İ/ı, büyük harf) | Doğru kontrol edilir (ör. "IŞIK" = "ışık") |
| 4.6 | Sonuç ekranında bir yanlışa "Aslında doğruydu" | "İtiraz edildi — doğru sayıldı", puan düzelir |
| 4.7 | "Kaydet" | "Kaydedildi. +XP"; sonraki grup açılır |
| 4.8 | "Yanlışları tekrar çalış" | Yalnızca yanlış kelimelerle kısa kart turu ve mini sınav; sonuç kaydedilmez |
| 4.9 | Bütün gruplar bitince Bugün ekranı | Yeni kelimeler Tamamlandı, Günlük test açık |

## 5. Günlük test

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 5.1 | Gruplar bitince Günlük test | Bugünün kelimeleri (+ son 7 günün hatalarından en fazla 8), yazılı, karışık yön |
| 5.2 | Sayfayı yenile | Aynı soru listesi |
| 5.3 | Bitir, bir yanlışa itiraz et, kaydet | "Kaydedildi. Puanın %x, +XP"; tam puanda "+50 XP bonus" |
| 5.4 | Bugün ekranı | Günlük test Tamamlandı |

## 6. Tekrar (ertesi gün)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 6.1 | Grup sınavından sonra Ben → "Tarihi 1 gün ileri al" | Bugün'de Tekrar "0/8" gibi sayaç (dünün kelimeleri) |
| 6.2 | Tekrar'ı aç | Kart Türkçe yüzle başlar; çevirince İngilizcesi; Bilemedim / Bildim |
| 6.3 | Her 5. kart | Yazılı soru (TR→EN); doğru/neredeyse = Bildim, yanlış = Bilemedim, itiraz edilebilir |
| 6.4 | Bir karta "Bilemedim" | Ana turdan sonra "Bilemediklerin — x kart kaldı" ek turunda tekrar gelir, "Bildim" diyene kadar döner |
| 6.5 | Tur bitince | "Tekrar bitti!", Bugün'de Tekrar Tamamlandı |
| 6.6 | Ayarlar → Tekrar butonları "Dörtlü" | Again / Hard / Good / Easy, kısayollar 1–4 |
| 6.7 | Oturum ortasında yenile | Kaldığın yerden devam |
| 6.8 | Bitince "Gerçek tarihe dön" | Banner kaybolur |

## 7. Seviye tespiti (İstem 6)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 7.1 | Seviye tespiti yapılmamış hesapla Bugün ekranı | Üstte "Önce bildiğin kelimeleri işaretle" davet kartı (Başla / Şimdilik geç) |
| 7.2 | Başla | "Sayfa 1/N", 50 kelime; her satırda büyük "Biliyorum" (yeşil) / "Bilmiyorum" butonları; varsayılan Bilmiyorum |
| 7.3 | Telefonda birkaç satıra hızlıca dokun | Butonlar parmakla rahat basılıyor, yanlış satıra basılmıyor; "Bu sayfada x biliyorum" sayacı değişiyor |
| 7.4 | "Hepsini biliyorum" / "Hepsini bilmiyorum" | Sayfadaki bütün (kilitsiz) kelimeler değişir |
| 7.5 | Bugünün kelimeleri | "Çalışılıyor" etiketiyle, değiştirilemez |
| 7.6 | Telefonda sayfayı aşağı kaydır | Kaydet butonları alt menünün hemen üstünde sabit duruyor |
| 7.7 | "Kaydet ve sonraki sayfa", sonra "Önceki sayfa" | Önceki sayfadaki seçimler korunmuş |
| 7.8 | "Kaydet ve şimdilik bitir" | Bugün ekranına döner, davet kartı yok |
| 7.9 | Ayarlar → "Seviye tespitini aç" | Seviye tespiti yeniden açılır |
| 7.10 | Ertesi gün (tarih ileri) yeni kelimeler | "Biliyorum" dediğin kelimeler gelmiyor |
| 7.11 | Bir "biliyorum"u "Bilmiyorum" yapıp kaydet | Kelime yeni kelime kuyruğuna geri döner |

## 8. Cümleler (İstem 6)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 8.1 | Grup sınavında bazı yanlışlarla bitir, Cümleler'i aç | Bugünün kelimeleri; sınavda yanlış yaptıkların başta, "sınavda zorlandın" etiketiyle |
| 8.2 | "AI kontrolü yakında" notu | Görünür |
| 8.3 | Bir kelime seç | Cümle kutusu ve yanında kelimenin örnek cümlesi (EN + TR) |
| 8.4 | Telefonda cümle yaz, Kaydet | Klavye kutuyu örtmüyor; sayaç "Bugün 1/3 cümle", "+15 XP"; cümle alttaki listede |
| 8.5 | 3. cümle | "Görev tamamlandı"; Bugün'de Cümleler Tamamlandı (geçici "tamamlandı" butonu yok) |
| 8.6 | 4. cümle | Sayaç 4/3, yine +15 XP |
| 8.7 | Bugün yeni kelime yokken (plansız gün) Cümleler | Son 7 günün kelimeleri önerilir |
| 8.8 | Diğer zorunlu görevler bitmişken son cümle | Kutlama ekranı |

## 9. Kelime bankası (İstem 6)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 9.1 | Kelimeler sekmesi | Liste, toplam kelime sayısı, sayfalama (50'li) |
| 9.2 | İngilizce ara (ör. "run"), Türkçe ara (ör. "koşmak", "IŞIK") | İlgili kelimeler; Türkçe büyük harfle de bulunur |
| 9.3 | Durum filtresi: Yeni / Öğreniliyor / Tekrarda / Oturmuş / Zaten biliyordum / Askıda | Doğru kelimeler |
| 9.4 | Kaynak, CEFR, Eklenme (7/30 gün) filtreleri | Doğru kelimeler |
| 9.5 | Sıralama: Alfabetik, Tarih, Zorluk | Sıra değişir |
| 9.6 | Görünüm: Kart | Kart ızgarası (telefonda tek sütun) |
| 9.7 | Bir kelimeyi aç | Anlamlar, örnek, kurduğun cümleler, geçmiş (her tekrar/sınav cevabı), sonraki tekrar tarihi, hatırlama olasılığı (%); |
| 9.8 | Anlamları değiştir, kaydet; sonra o kelime sınavda gelince | Yeni anlam gösterilir ve doğru sayılır |
| 9.9 | Alternatif ekle (ör. "colour"), × ile sil | Liste güncellenir; TR→EN sorusunda alternatif doğru sayılır |
| 9.10 | Askıya al / Askıdan çıkar | Askıdaki kelime tekrarda ve yeni kelimelerde gelmez |
| 9.11 | Sıfırla → "Evet, sıfırla" | Kelime "Yeni" olur, geçmiş korunur |
| 9.12 | "+ Kelime ekle": kelime ve Türkçe anlam yaz, ekle | Kelimenin sayfası açılır; ertesi gün yeni kelimelerde ilk sırada gelir |
| 9.13 | Aynı kelimeyi tekrar ekle / listede olan bir kelimeyi ekle | "Bu kelime zaten bankada." ve "Kelimeyi aç" bağlantısı |
| 9.14 | Ayarlar'da yapay zekâyı aç, "Yapay zekâyla doldur" | Anlam, tür, örnek, CEFR dolar (Gemini anahtarı gerekir). Kapalıyken buton yok, açıklama var |
| 9.15 | "CSV indir" | Excel'de Türkçe karakterler doğru açılır |
| 9.16 | "Anki TSV indir", Anki → Dosya → İçe aktar | Ön yüz İngilizce, arka yüz Türkçe, etiketler; ayar sormadan sütunlar doğru eşleşir |

## 10. Verilerimi indir (İstem 6)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 10.1 | Ayarlar → "Verilerimi indir" (telefon ve bilgisayar) | `englishforge-YYYY-MM-DD.json` iner |
| 10.2 | Dosyayı aç | `tables` altında profiles, user_words, review_logs, study_days, quiz_attempts, sentences, badges, ai_usage, manual_words |

## 11. Ayarlar

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 11.1 | Günlük yeni kelimeyi 12 yap, ertesi gün | 8 + 4'lük iki grup |
| 11.2 | Geçersiz değer (ör. grup boyu 20) | Alan kırmızı, kaydedilmez |
| 11.3 | Zorunlu görevlerden Cümleler'i çıkar | Gün, cümle kurmadan tamamlanır |

## 12. Kutlama ve rozet bildirimi (İstem 7)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 12.1 | Günün son zorunlu görevini bitir, Bugün'e dön | Konfeti, "Gün tamamlandı!", günün özeti (yeni kelime, doğruluk, süre, XP) ve o gün kazanılan rozetler |
| 12.2 | "Kapat"a bas, sayfayı yenile | Kutlama aynı gün yeniden çıkmaz; "✓ Gün tamamlandı" şeridi kalır |
| 12.3 | Telefonda / bilgisayarda "Hareketi azalt" (reduced motion) açıkken 12.1 | Konfeti yok, kutlama kartı var |
| 12.4 | İlk günü tamamla (ya da 50. cümleyi kur) | Sağ altta (telefonda alt menünün üstünde) "Yeni rozet: …" bildirimi; birkaç saniyede kendiliğinden kapanır, × ile de kapanır |

## 13. Ben sayfası (İstem 7)

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 13.1 | Ben'i aç | Seri, en uzun seri, dondurma hakkı (x/2), toplam XP ve seviye, öğrenilen kelime, NGSL % (çalışılan + seviye tespitinde bilinen), tahmini NGSL bitişi, IELTS'e kalan gün |
| 13.2 | Ayarlar'da IELTS hedef tarihini değiştir | Geri sayım ve hedef tarih güncellenir |
| 13.3 | Aktivite takvimi (telefonda yatay kaydır) | Son 12 ay; en yeni hafta sağda; çalışılan günler XP'ye göre koyulaşır; donmuş gün mavi; hücreye uzun basınca / üstüne gelince tarih ve XP |
| 13.4 | Rozet vitrini | 15 rozet: kazanılanlar renkli ve tarihli, kazanılmayanlar soluk ve koşuluyla |

## 14. Seri, dondurma ve haftalık rapor (İstem 7)

Geliştirici araçlarıyla (Ben → Geliştirici araçları, yalnızca `npm run dev`, test kullanıcısıyla). "Gün sayısı" alanıyla N gün ileri alınca aradaki günler açılmadan atlanır (kaçırılmış gün). Otomatik testte (`e2e/gamification.dev.spec.ts`) aynısı yapılıyor; burada gözle bakmak için.

| # | Ne denenecek | Ne görülmeli |
|---|---|---|
| 14.1 | Ayarlar → Zorunlu görevler: yalnızca Tekrar (kart yokken açılan her gün kendiliğinden tamamlanır). 7 gün boyunca "Tarihi 1 gün ileri al" | Seri 7, "Dondurma hakkı: 1/2", "7 günlük seri" rozeti |
| 14.2 | "Gün sayısı" 2 → "İleri al" (1 gün kaçır) | Seri bozulmaz (bugünle +1), hak 0/2; Ben → takvimde kaçırılan gün mavi |
| 14.3 | Hak yokken bir gün daha kaçır | Bugün'de "Yeniden başlamak en önemli adım" kartı; suçlayıcı değil, cesaretlendirici metin. Ertesi gün kaybolur |
| 14.4 | Pazar gününe gel | "Haftalık rapor": öğrenilen kelime, hatırlama oranı, süre, tamamlanan gün, test ortalaması, en zor 5 kelime, yarınki öneri, veri yedeği hatırlatması. × ile kapanır |
| 14.5 | Haftada 3+ gün kaçırıp Pazartesi'ye gel | "Günlük kelime sayısı önerisi" (ör. 8 → 4) ve gerekçeler. "Uygula" → Ayarlar'da günlük yeni kelime 4; "Şimdilik kalsın" → değişmez. İkisinde de kart o hafta bir daha çıkmaz |
| 14.6 | Pazartesi'yi atlayıp Salı açılırsa | Öneri kartı Salı çıkar (karar verilene kadar hafta içinde) |
| 14.7 | Bitince "Gerçek tarihe dön" ve Ayarlar'ı eski hâline getir | — |
