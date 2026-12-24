PUAN 6.5
GEREKCE Tek tek ekranların çoğu temiz ve sakin. Puanı düşüren, ekranların arasındaki akış: sezon sonu, kovulma, gelen teklif ve oynanan maç oyuncuya söylenmiyor; takvim ve elle oynatma oyunun bir kısmını geride bırakıyor.

10 için kalan en önemli 3 şey:
1) Sezon devri yaşanan bir an olmalı: özet, son gazete, ödül, yeni bütçe, yeni hedef. Yarıda kesilince de lig durmamalı.
2) Gece görevi, saat ayarı ve "Sıradaki Haftayı Oyna" aynı günü eksiksiz oynatmalı.
3) Pano "dün gece ne oldu, benden ne bekleniyor" sorusunu cevaplamalı: oynanan maç, gelen teklif, yeni mesaj.

Ekran puanları (0-10):
Açılış sayfası 9
Kayıt 7
Lobi 8
Pano 7
Kadro ve Dostluk Maçı 7,5
Taktik 8,5
Maç izleme 9 (maça ulaşma ve hatırlama 6)
Pazar, yeni ligde 7
Gazete 6,5
Sohbet 7,5
Puan Durumu 8,5
Kupa 6,5
İstatistik 7
Finans 7
Tesisler ve Teknik Kadro 5
Sponsor 7,5
Basın Toplantısı 4,5
Yönetim Hedefi 5
Casus 6,5
Kulüp ve oyuncu sayfaları 8,5
Profil 8
Lig Ayarları 8,5
Sezon devri 2
Kovulma 1

Not: sahibin sade arayüz tercihi hafıza notunda da var (24 Aralık 2026). Öneriler ona göre düz satır, pencere ve tek dolu düğmeyle yazıldı.

OYNANAN "Yeni kullanıcı yolu:\n- Açılış sayfasına 1440 ve 390'da, iki temada bakıldı. Kayıt 8,7 sn sürdü.\n- İkinci kullanıcı davet koduyla katıldı (1,1 sn).\n- İlk pano, taktik, pazar, casus, sponsor, tesis ve personel pencereleri açıldı.\n- İlk maç 390'da baştan sona izlendi. İlk iki haftanın gazetesi okundu.\n\nSezon:\n- Kendi ligimde 34 hafta elle oynandı. 86 puan ve +62 averajla şampiyon olunup devir yaşandı.\n- \"end\" kopyasında son maç günü gece göreviyle oynatıldı. Devir iki menajerin gözünden incelendi.\n- Kovulma, küme düşme ve yarıda kesilen devir ayrı kopyalarda benzetildi.\n\nİki menajer (\"two\" kopyası): karşılıklı sohbet, €28M'lik doğrudan teklif, dostluk maçı, günlük ödül (iki ligle), basın toplantısı, lig ayarları ve lobiden ikinci lig kurma denendi.\n\nTarama:\n- 24 sayfa gezildi: hepsi 200, kırık bağlantı 0, konsol hatası 0.\n- 16 ekran 390 açık ve 1440 açıkta denetlendi. Önemli akışlara koyu temada da bakıldı.\n- 6 sayfada 26'şar Tab ile klavye odağı denendi, halkasız öğe 0.\n\nBetikler <geçici>/aud/_lab/oynanis/ altında, görüntüler <geçici>/lab/shots-oynanis/ altında. Kaynak dosyalara dokunulmadı, başlattığım sunucular durduruldu.\n\nDosya yolları ve satır numaraları salt okunur kopyaya göre. Aynı göreli yol asıl depoda da geçerli olmalı."

OLCUM "- Kayıt 8,7 sn, kodla katılma 1,1 sn, lobiden lig kurma en çok 3,6 sn (bekleme payı dahil).\n- Elle hafta 1,3-3,2 sn, sezonun son haftası 5,1 sn.\n- Maç günü 961 sorgu: 1,8 sn, 5 ms gecikmeyle 6,9 sn.\n- Sezon devri 1292 sorgu: 1,6 sn, 5 ms gecikmeyle 8,8 sn.\n- Sohbet: kendi mesajı 131 ms, karşı ekran 4,4 sn.\n- Elle 10 hafta: 0 transfer, kupa 0/8, sponsor 14/15 hafta, 43 sakat, sıradaki maç 8 gün sonra.\n- Yeni ligde ilk gece: 36 maç, 2 hafta birden, 1 gazete.\n- Devir: kasa €416,9M iken €120,4M; prestij 87'den 94'e ve 78'den 82'ye; güven 60'tan 85'e ve 60'tan 80'e.\n- Seri: 1 gün atlayınca 7 gün ödül 0, 5. günden sonra kulüp her gece yapay zekâda.\n- Basın: sezonda +25,5 prestij; uyum derbi %10, şampiyonluk %23, kötü form %58.\n- Gazete: 33 sayı, 3 manşet kalıbı, 21 sayıda çelişkili golcü cümlesi.\n- Kupa kartı taşması: 1440'ta 31 px, 1100'de 48 px, 920'de 93 px.\n- Tarama: 24 sayfa 200, kırık bağlantı 0, konsol hatası 0. Telefonda 44px altı tek hedef 'Ödülü Al' (84x40). Masaüstünde menü 40px, bölüm sekmeleri 34px."

--- 1. [hata] onem 3: Tesisler ve Teknik Kadro pencerelerinde bütün fiyatlar €NaNM görünüyor
KANIT: Pano, Kulüp İşleri, Tesisler ya da Teknik Kadro açılınca her fiyat ve düğme €NaNM yazıyor. Oyuncu neye kaç para verdiğini göremeden harcama yapıyor.

Neden: upgrade-widget.tsx:12 ve staff-widget.tsx:17 virgüle çevrilmiş metne birli artı uyguluyor: +(cents / 100_000_000).toFixed(1).replace(".", ","). Sonuç NaN. sponsor-widget.tsx:22 aynı işi doğru yapıyor.

Görüntüler: <geçici>/lab/shots-oynanis/dlg-tesis.png ve <geçici>/lab/shots-oynanis/dlg-kadro2.png
ONERI: utils.ts içine tek yardımcı koy: fmtMilyon(cents) = `€${String(+(cents / 100_000_000).toFixed(2)).replace(".", ",")}M`. Üç pencere de onu kullansın, yerel fmtM'ler silinsin.

Test: fmtMilyon(250_000_000) sonucu €2,5M olmalı. Ayrıca pano pencerelerinin metninde NaN geçmediğini denetleyen bir test ekle.
DOSYA: ['<geçici>/aud/app/(app)/dashboard/upgrade-widget.tsx', '<geçici>/aud/app/(app)/dashboard/staff-widget.tsx', '<geçici>/aud/app/(app)/dashboard/sponsor-widget.tsx', '<geçici>/aud/lib/utils.ts']

--- 2. [eksik] onem 3: Sezon sonu hiçbir ekranda anlatılmıyor, son haftanın gazetesi hiç çıkmıyor
KANIT: Elle oynanan ligde şampiyon oldum (86 puan). Tek tepki 'Hafta 34 oynandı, 18 maç oynandı' bildirimiydi. Gece göreviyle yapılan devirde Fenerbahçe ligi ve kupayı aldı. Pano ertesi gün yalnız 'Sezon 4, 0. hafta', '9. sırada' ve 'Şampiyonluk, 8 sıra geridesin' dedi.

- Şampiyon cümlesi yalnız Sohbet akışına yazılıyor. Gece devrinden sonra akışta görünen 30 satırın 30'u bot kulüplerin sponsor bitişiydi, şampiyon satırı görünmedi (training.ts:339 her kulüp için satır yazıyor).
- Son gazete 33. haftada kaldı. Devir maç gününün içinde yapılıyor (match-day.ts:211), gazete ise yeni sezon numarasıyla arıyor (newspaper.ts:297).
- season_history sıra, puan, G/B/M, gol, kupa, terfi, düşme ve golcüyü yazıyor (season.ts:283). Bu tabloyu okuyan tek satır kod yok.
- Küme düşen oyuncu yalnız lig adının 1. Lig olduğunu görüyor.

Görüntüler: <geçici>/lab/shots-oynanis/devir-elle-toast.png, <geçici>/lab/shots-oynanis/devir-a-sohbet-1440-dark.png, <geçici>/lab/shots-oynanis/dustu-a-dashboard-1440-light.png
ONERI: 1) season.ts: sezon numarasını ilerleten güncellemeden önce runWeeklyNewspaper({ leagueId }) çağır. Son haftada manşet şampiyona ait olsun.
2) Yeni sorgu (season-summary): önceki sezonun season_history satırı, defterdeki ödül ve açılış bütçesi, yeni hedef.
3) Pano: weekNumber 0 ve seasonNumber 1'den büyükse mevcut Dialog bir kez açılsın. Başlık 'Sezon 3 Bitti'. Düz satırlar: Sıra ve Puan, En Golcün, Kupa, Ödül, Yeni Bütçe, Yeni Hedef. Terfi ya da düşme tek cümle. Tek dolu düğme 'Yeni Sezona Başla'. Görüldü bilgisi localStorage'da ef.sezon.<lig>.<sezon>.
4) Profil: aynı tablodan 'Geçmiş Sezonlar' listesi, düz satır.
5) training.ts: sponsor bitişi akışa yalnız ownerUserId doluysa yazılsın.
6) season.ts:525 akış cümlesine küme düşenleri de ekle, insan menajerlere bildirim gönder.
DOSYA: ['<geçici>/aud/lib/jobs/season.ts', '<geçici>/aud/lib/jobs/newspaper.ts', '<geçici>/aud/lib/jobs/match-day.ts', '<geçici>/aud/lib/jobs/training.ts', '<geçici>/aud/app/(app)/dashboard/page.tsx', '<geçici>/aud/app/(app)/profile/page.tsx', '<geçici>/aud/lib/push-dispatch.ts']

--- 3. [hata] onem 3: Sezon devri yarıda kesilirse lig sonsuza dek duruyor
KANIT: season.ts:116 önce sezon numarasını ilerletiyor, sonra 1292 ayrı sorguyla devri yapıyor. Hepsi tek işlem (transaction) içinde değil. 5 ms gecikmeyle bir ligin devri 8,8 sn, öncesindeki maç günü 961 sorgu ve 6,9 sn sürdü.

İşlev süresi bu aralıkta dolarsa ne olduğunu benzettim: numara ilerledi, gerisi yapılmadı.
- Lig 'sezon 4, hafta 0, fikstür 0' durumunda kaldı.
- Ertesi gece runMatchDay { simulated: 0 } döndü. Vadesi gelmiş maç yoksa fonksiyon hemen çıkıyor (match-day.ts:49), devre hiç bakılmıyor.
- Elle oynatma yolu ise ikinci kez devir yapıp sezon 5'e geçti ve 3. sezonun sonuçlarını 4. sezon diye arşivledi.

Canlıda yaşandığını görmedim, risk benzetimle gösterildi. Betikler: <geçici>/aud/_lab/oynanis/yarimdevir.ts ve <geçici>/aud/_lab/oynanis/devirsayi.ts
ONERI: 1) Devrin tamamını, sezon numarası talebi dahil, tek db.transaction içine al. Yarıda kalırsa hepsi geri döner.
2) Oyuncu ve kulüp yazımlarını toplu yap (unnest ya da CASE). Hedef: 1292 sorgu yerine 40'ın altı (tahmin).
3) Gece görevine ek tarama koy: durumu aktif olup 'scheduled' maçı kalmayan ligler için rollSeasonIfDone çağrılsın.
4) Eskiden yarım kalmış lig için onarım: içinde bulunulan sezonun hiç fikstürü yoksa ve önceki sezon season_history'de yoksa numarayı bir geri alıp devri baştan çalıştır.
5) Test: talepten sonra hata fırlat, ikinci çağrıda sezon yalnız 1 artsın ve fikstür 612 olsun.
DOSYA: ['<geçici>/aud/lib/jobs/season.ts', '<geçici>/aud/lib/jobs/match-day.ts', '<geçici>/aud/app/api/cron/daily/route.ts']

--- 4. [hata] onem 3: Sıradaki Haftayı Oyna düğmesi oyunun yarısını ilerletiyor
KANIT: Lobiden kurulan ligde bu düğme varsayılan olarak açık. dashboard/actions.ts:84-107 yalnız o haftanın maçlarını şimdiye çekip maç, gazete, antrenman ve kaşifi çalıştırıyor. Ekonomi yalnız üç haftada bir çağrılıyor (satır 105) ve 20 saatlik beklemeye takılıyor (training.ts:294). Bot menajer, fiyat düşüşü, teklif sonuçlandırma, pencere kapanışı ve transfer botu hiç koşmuyor. Kalan takvim kaymıyor.

Art arda 10 hafta oynattım:
- 0 transfer, hep aynı 10 ilan
- kupanın ilk turu 0/8 maç
- sponsor sözleşmesinde 15 haftanın 14'ü duruyor, 5 olmalıydı
- 43 sakat gerçek günlerin geçmesini bekliyor
- sıradaki maç 8 gün sonra

33. haftada pano 'sıradaki maç 26 Ocak, 32 gün 22 saat' dedi. Kupa bütün sezon hiç oynanmadı.
ONERI: 1) Gece görevinin adımlarını tek runLeagueDay(leagueId, { force }) fonksiyonunda topla. Hepsi zaten leagueId alıyor. Gece görevi de düğme de bunu çağırsın.
2) Düğme önce o ligin takvimini 24 saat geri çeksin: fixtures.scheduledAt, cupFixtures.scheduledAt, players.injuryUntil, kaşif dönüşü, ilan ve teklif bitişleri. Sonra günü oynatsın.
3) force ile ekonominin 20 saatlik beklemesi geçilsin, üç haftada bir koşulu kalksın.
4) Test: 8 kez bas, kupanın ilk iki turu oynanmış, sponsorun 7 haftası kalmış, sıradaki maç yarın olsun.
DOSYA: ['<geçici>/aud/app/(app)/dashboard/actions.ts', '<geçici>/aud/app/api/cron/daily/route.ts', '<geçici>/aud/lib/jobs/training.ts', '<geçici>/aud/lib/jobs/cup.ts']

--- 5. [hata] onem 3: Seçilen maç saati gerçekte uygulanmıyor
KANIT: vercel.json içinde tek zamanlama var: 10 18 * * *, yani her gün 21:10 İstanbul. Saatlik tetik game-loop.yml dosyasında yorum satırı. Arayüz ise 24 saati seçtiriyor ve 'Maçlar her gün bu saatte oynanır' diyor (lobi, Lig Ayarları, açılış sayfası soruları).

Bu zamanlamayla 22:00 seçen ligin maçı ertesi gün 21:10'da, 23 saat 10 dakika geç oynanır. 12:00 seçende gecikme 9 saat 10 dakika.

Başlama saatini 3 saat geçirdiğim ligde pano hâlâ 'Maç Birazdan Oynanıyor' yazıyordu (kickoff-countdown.tsx:26). Görüntü: <geçici>/lab/shots-oynanis/gecmis-baslama-390-light.png
ONERI: 1) Ziyaretle tetikle: uygulama düzeninde next/server after() ile, ligin vadesi geçmiş maçı varsa job_runs üzerinden tek hak alıp runLeagueDay çalıştır. Üyelerden biri girince hafta oynanır, kimse girmezse gece görevi toplar.
2) game-loop.yml içindeki saatlik schedule'ı aç.
3) Bunlar gelene kadar saat seçicisini gizle ya da 21:00'e sabitle, yanlış söz verme.
4) Geri sayım bittikten 10 dakika sonra metin 'Maç Sırada, Az Sonra Oynanacak' olsun ve sayfa 15 saniyede bir yenilensin.
DOSYA: ['<geçici>/aud/vercel.json', '<geçici>/aud/.github/workflows/game-loop.yml', '<geçici>/aud/app/(app)/layout.tsx', '<geçici>/aud/app/(app)/dashboard/kickoff-countdown.tsx', '<geçici>/aud/lib/jobs/claim.ts']

--- 6. [hata] onem 3: Yeni ligin ilk günü bozuk: geçmişe yazılan maç, iki hafta birden, kulüp seçimi yok
KANIT: Takvim: create-league.ts:582 ilk haftayı bugünün maç saatine yazıyor, akış ise 'İlk maç yarın 21:00' diyor (satır 661). 22:08'de kurulan ligde 1. hafta o günün 21:00'ine, yani geçmişe düştü. İlk gece görevi 36 maçı, 1. ve 2. haftayı birlikte oynattı. Yalnız 2. haftanın gazetesi çıktı.

Casus: başlama saati geçmişken casus bir sonraki haftanın rakibini izliyor. Ekranda Erzurumspor FK vardı, rapor Amed SK için geldi, €1M kesildi (spy-actions.ts:58). Görüntü: <geçici>/lab/shots-oynanis/dlg-casus.png

İlk oturum: kayıt olan kurucu hep Fenerbahçe kadrosunu (ortalama 79,1) alıyor, kulüp ya da zorluk seçemiyor. Kayıt sırasında kodla katılana rastgele bir kulüp düşüyor ve adı değişiyor (Konyaspor geldi). Kayıt yolu manualAdvanceEnabled göndermiyor, bu yüzden ilk gün oynatılacak maç yok. Pazarda 57-73 güçte 10 ilan var, serbest oyuncu 0.
ONERI: 1) create-league.ts:584: r yerine r + 1 (season.ts:481 ile aynı).
2) match-day.ts: bir turda lig başına yalnız en küçük haftayı oynat, sonraki hafta antrenman ve gazeteden sonra gelsin.
3) spy-actions.ts:58 koşulunu kaldır, pano ile casus aynı 'sıradaki maç' fonksiyonunu kullansın.
4) register/actions.ts: manualAdvanceEnabled: true gönder, ilk maç ilk oturumda oynanabilsin.
5) Kayıttan sonra lobideki kulüp listesini göster, kurucuya da. Her satırda güç, hedef ve bütçe yazsın. Kodla kayıt olan da aynı listeden seçsin.
6) Şifre yenileme yolu yok (kodda sonuç 0). E-posta altyapısı istediği için ayrı iş olarak yaz.
DOSYA: ['<geçici>/aud/lib/actions/create-league.ts', '<geçici>/aud/lib/actions/join-league.ts', '<geçici>/aud/lib/jobs/match-day.ts', '<geçici>/aud/app/(app)/dashboard/spy-actions.ts', '<geçici>/aud/lib/queries/dashboard.ts', '<geçici>/aud/app/(auth)/register/actions.ts', '<geçici>/aud/app/(app)/lobby/lobby-client.tsx']

--- 7. [hata] onem 3: Günlük seri kırılınca takılıyor, her gün giren oyuncunun kulübü yapay zekâya geçiyor
KANIT: login-streak.ts:47 son giriş tarihini yalnız seri sayısı değişince yazıyor. Seri 1 iken bir gün atlanınca yeni seri yine 1 oluyor, tarih hiç güncellenmiyor.

Ölçüm (<geçici>/aud/_lab/oynanis/seri.ts): 1. gün gir, 2. gün atla, sonra her gün gir.
- 7 gün boyunca seri 1, ödül 0.
- 5. günden sonra gece görevi kulübü 'menajer yok' sayıp yardımcı antrenöre verdi (inactivity.ts:41).
- Yardımcı bir gecede 4-3-3'ü 4-4-2 yaptı, presi 3'ten 1'e indirdi, fizyoterapist ve kaşif tuttu, €25M harcadı (<geçici>/aud/_lab/oynanis/devral.ts).

Seri 7'yi gördükten sonra kırılınca ödül 7 gün gelmiyor, çünkü lastStreakRewardDay sıfırlanmıyor (satır 56 ve 68).

İki ligde kulübü olan oyuncuda ödül yanlış lige gidiyor. Deneme Ligi panosunda 'Ödülü Al' dedim, '+€200K kasaya girdi' yazdı. O kasa €120,4M'de kaldı, para öbür ligdeki Galatasaray'a girdi (€336,7M iken €336,9M). Neden: satır 74 rastgele ilk kulübü alıyor.
ONERI: 1) Satır 47 koşulu: lastLoginAt boşsa ya da gap 1 veya fazlaysa yaz. Yeni seri 1 ise aynı yazımda lastStreakRewardDay: 0.
2) Gün farkını ligin saat dilimiyle hesapla. Sunucu saati UTC ise gün İstanbul'da 03:00'te dönüyor.
3) claimLoginReward(userId, clubId): streak-actions.ts etkin kulübü geçirsin.
4) Devralınan insan kulübünde yapay zekâ yalnız sakat ve cezalının yerine oyuncu koysun. Alım, personel ve diziliş değiştirmesin.
5) Dönen oyuncuya panoda tek satır: 'Yardımcın 2 Gece Takımı Yönetti'.
6) 'Ödülü Al' düğmesi 84x40, yüksekliği 44 yap.
7) Test: 1 gün atla, 3 gün gir. Seri 1, 2, 3 ve her gün ödül olsun.
DOSYA: ['<geçici>/aud/lib/actions/login-streak.ts', '<geçici>/aud/app/(app)/dashboard/streak-actions.ts', '<geçici>/aud/app/(app)/dashboard/streak-banner.tsx', '<geçici>/aud/lib/ai/inactivity.ts', '<geçici>/aud/lib/ai/manager.ts']

--- 8. [eksik] onem 3: Oynanan maç panoda yok, izlenen maçın sonucu yeniden gizleniyor
KANIT: Oyunun günlük döngüsü 'dün gece maçım oynandı, izleyeyim' olmalı. Gece görevinden ya da 'Sıradaki Haftayı Oyna' düğmesinden sonra panoda son maçtan tek kelime yok. Pano yalnız sıradaki maçı basıyor, sorgusunda son maç alanı yok.

Düğmenin bildirimi 'Hafta 1 oynandı, 18 maç oynandı, gazete yayında' diyor ve oyuncuyu maçına götürmüyor (play-round-button.tsx:23-29). Maç Takım altındaki Son Maç sekmesinde duruyor.

Maçı izledim ya da 'Sonuca Git' dedim, panoya gidip döndüm. Ekran yine 'Maç oynandı, sonucu izlemeden görmeyeceksin' dedi. Görüldü bilgisi hiçbir yerde saklanmıyor.

Görüntüler: <geçici>/lab/shots-oynanis/mac-sonuc-390-dark.png ve <geçici>/lab/shots-oynanis/mac-geri-390-dark.png
ONERI: 1) dashboard.ts: kulübün son biten maçını döndür (id, rakip, ev ya da deplasman).
2) Pano: maç izlenmemişse sıradaki maç kartının üstünde tek düz satır 'Gençlerbirliği Maçın Oynandı' ve dolu düğme 'Maçı İzle'. O sırada 'Taktiği Hazırla' sade düğme olsun, dolu düğme tek kalsın. İzlendiyse satır '2-0 Kazandın' ve gazete bağlantısı olsun.
3) Görüldü bilgisi: localStorage ef.izlendi, son 20 maç kimliği. match-ui.tsx açılışta okusun, izlenmiş maç doğrudan sonuçla açılsın.
4) play-round-button.tsx başarıda /match sayfasına götürsün.
5) kickoff-countdown.tsx: KickoffCountdown'a key olarak kickoffMs ver, hafta değişince eski sayaç görünmesin.
DOSYA: ['<geçici>/aud/lib/queries/dashboard.ts', '<geçici>/aud/app/(app)/dashboard/page.tsx', '<geçici>/aud/app/(app)/dashboard/next-match.tsx', '<geçici>/aud/app/(app)/dashboard/play-round-button.tsx', '<geçici>/aud/app/(app)/match/match-ui.tsx']

--- 9. [eksik] onem 3: Gelen teklif, yeni mesaj ve satış hiçbir yerde haber verilmiyor
KANIT: Bir menajerle ötekinin oyuncusu Ismail Jakobs için €28M teklif ettim. Karşı tarafın panosunda teklif sözü yok, menüde işaret yok. Teklif yalnız Transfer ekranının Teklifler sekmesinde '1' olarak duruyor ve 72 saatte düşüyor. Görüntü: <geçici>/lab/shots-oynanis/teklif-rakip-pano-390.png

Sohbet mesajı açık sohbet ekranına 4,4 saniyede düşüyor. Panodaki oyuncu ise mesajdan hiç haber almıyor.

Satış bildirimi yazılmış ama hiç çağrılmıyor: dispatchTransferPush (push-dispatch.ts:80).

Maç bildirimi skoru söylüyor: 'Galatasaray 1 - 1 Fenerbahçe'. Maç ekranı ise skoru bilerek saklıyor. Başlıklarda emoji, kaşif bildiriminde uzun tire var.

Bildirim açma yalnız arma menüsünde. Anahtar tanımlı değilse oyuncu 'VAPID anahtarı ayarlanmamış (dev modu)' yazısını görüyor.
ONERI: 1) Pano: bekleyen gelen teklif varsa Kulüp İşleri'nin ilk satırı 'Gelen Teklif' olsun, altında 'Fenerbahçe, Ismail Jakobs için €28M'. Teklifler sekmesini açsın.
2) Menü: Transfer'e bekleyen teklif varken, Gündem'e okunmamış mesaj varken tek nokta. Sayaç yok. Son okunan zaman localStorage'da ef.sohbet.<lig>.
3) dispatchTransferPush'u yeni teklif, karşı teklif, kabul ve satışta çağır (offer-actions.ts, transfer-settle.ts ve manager.ts:1163'teki insan kulübe giden teklif).
4) Maç bildirimi: başlık 'Maçın Oynandı', gövde 'Gençlerbirliği - Fenerbahçe, izlemek için aç'. Skor ve emoji yok.
5) İlk maçtan sonra panoda bir kez 'Maç Bitince Haber Ver' satırı göster. Anahtar yoksa bildirim düğmesini gizle.
DOSYA: ['<geçici>/aud/lib/push-dispatch.ts', '<geçici>/aud/app/(app)/transfer/offer-actions.ts', '<geçici>/aud/lib/transfer-settle.ts', '<geçici>/aud/lib/ai/manager.ts', '<geçici>/aud/app/(app)/layout.tsx', '<geçici>/aud/components/layout/top-nav.tsx', '<geçici>/aud/components/layout/mobile-bottom-nav.tsx', '<geçici>/aud/components/push-subscribe.tsx', '<geçici>/aud/app/(app)/dashboard/page.tsx']

--- 10. [eksik] onem 3: Kovulma oyuncuya söylenmiyor, kovulduğu kulübü hemen geri alabiliyor
KANIT: Güven 0 olunca board.ts:75-95 kulübü bota verip akışa bir satır yazıyor. Benzetimde kovulan menajerin açtığı her sayfa lobiye yönlendi (session.ts:52). Lobide yalnız 'Ligine Başla' yazıyor: kovulduğu, nedeni ve eski kulübü yok.

Davet koduyla girince az önce kovulduğu Galatasaray listede duruyor ve 'Bu Kulübü Al' çalışıyor. Görüntü: <geçici>/lab/shots-oynanis/kolaj-kovulan.png

Uyarı da yok: güven yalnız sezon sonunda değiştiği için kovulma sürpriz oluyor.

Kendi isteğiyle ligden ayrılma ve kurucu devri de yok. Kodda bu işlere ait hiçbir şey bulunamadı.
ONERI: 1) board.ts: kovulunca achievements tablosuna code 'dismissed', payload { season, userId, goal, rank } yaz. Kolonlar metin, şema göçü gerekmez. Profil rafı bu kodu göstermemeli, yoksa etiketi olmadığı için sayfa kırılır.
2) lobby/page.tsx: users.currentLeagueId dolu ama o ligde kulüp yoksa bu kaydı oku. Başlık 'Galatasaray Seninle Yollarını Ayırdı'. Tek cümle neden: 'Hedef ilk 4'tü, 12. bitirdin'. Tek dolu düğme 'Yeni Kulüp Seç', aynı ligin boş kulüplerini açsın.
3) join-league.ts: aynı ligde kovulduğu kulüp bir sezon seçilemesin.
4) Lig Ayarları'nın sonuna sade 'Kulüpten Ayrıl' düğmesi ve onay penceresi. Kurucu ayrılırken kuruculuk ligdeki en eski menajere geçsin.
DOSYA: ['<geçici>/aud/lib/jobs/board.ts', '<geçici>/aud/lib/session.ts', '<geçici>/aud/app/(app)/lobby/page.tsx', '<geçici>/aud/app/(app)/lobby/lobby-client.tsx', '<geçici>/aud/lib/actions/join-league.ts', '<geçici>/aud/app/(app)/profile/page.tsx', '<geçici>/aud/app/(app)/league-settings/page.tsx']

--- 11. [eksik] onem 3: Sezon devrinde kasa ve teknik kadro açıklamasız sıfırlanıyor
KANIT: season.ts:415 her kulübün kasasını prestij bütçesine çekiyor, satır 431 teknik kadroyu boşaltıyor. Ölçüm: Galatasaray €416,9M iken €120,4M'ye indi (−€296,4M). Elle oynanan ligde fark −€201M.

Finans ekranındaki tek iz 'Diğer: Sezon açılış bütçesi −€201M'. Kasanın sezon sonunda kapanacağını söyleyen hiçbir metin yok. Pano 'Teknik Kadro, 3 görev boş' diyor, nedenini yazmıyor.

Kış transfer dönemi 34 haftalık sezonda 19. haftada kapanıyor. Sonraki 15 haftada kazanılan para yalnız tesis ve personele gidebiliyor, sonra siliniyor. Oyuncu bunu ancak kaybedince öğreniyor.

Görüntü: <geçici>/lab/shots-oynanis/devir-elle-sonra-finances.png
ONERI: 1) Finans: kasanın altına tek cümle: 'Kasa sezon sonunda kapanır. Yeni sezon bütçen prestijine göre €X' (seasonBudgetCents(prestige)).
2) Pano: kış dönemi açıkken Kulüp İşleri'nde bir satır: 'Bu Sezonun Parası Sezon Sonunda Kapanır', Finans'a götürsün.
3) finances.ts: notu 'Sezon açılış bütçesi' olan satırın etiketi 'Diğer' yerine 'Yeni Sezon Bütçesi' olsun.
4) Devirde teknik kadro boşalınca pano notu: 'Sözleşmeler bitti, 3 görev boş'.
5) Denge seçeneği (tahmin, ölçülmeli): kalan paranın %10'u, en çok €25M, yeni sezona devretsin. Böylece son haftaların geliri boşa gitmez.
DOSYA: ['<geçici>/aud/lib/jobs/season.ts', '<geçici>/aud/lib/money.ts', '<geçici>/aud/lib/queries/finances.ts', '<geçici>/aud/app/(app)/finances/page.tsx', '<geçici>/aud/app/(app)/dashboard/staff-widget.tsx']

--- 12. [denge] onem 3: Basın toplantısı duruma uymuyor ve bedava prestij veriyor
KANIT: Yalnız 4 soru var ve seçim kulüp, hafta, sezon karmasıyla yapılıyor (press-conferences.ts:137). Galatasaray'ın sıradaki maçı Alanyaspor deplasmanıyken pano 'Bu hafta derbi var. Rakip basında pek konuşmuyor' dedi. Görüntü: <geçici>/lab/shots-oynanis/teklif-rakip-pano-390.png

Sorunun duruma uyma oranı:
- derbi sorusu %10 (311'de 32)
- şampiyonluk yarışı sorusu %23 (305'te 69)
- kötü form sorusu %58 (283'te 164)

Her hafta en iyi cevabı seçmek sezonda +25,5 prestij veriyor. Lig şampiyonluğu yalnız +8. Prestij 62'den 87'ye çıkınca sezon bütçesi €104M'den €124M'ye yükseliyor. 'Şampiyon olacağız' cevabı +1 moral ve +1 prestij veriyor, hiçbir bedeli yok.
ONERI: 1) pickPromptFor durumu alsın. Derbi sorusu yalnız gerçek derbide. Şampiyonluk sorusu 8. haftadan sonra ilk 3'teyken. Kötü form sorusu son 3 maçta en çok 2 puan alınınca. Genç yetenek sorusu bekleyen teklif varken.
2) Nötr havuz ekle: rakip, sakatlık, galibiyet serisi, yeni transfer. Toplam en az 12 soru. Uyan soru yoksa o hafta toplantı olmasın.
3) İddialı cevap bir söz olsun: sonraki maç kazanılırsa +1 prestij, kaybedilirse −1 prestij ve −1 moral. Etkiyi match-day.ts içinde, maç sonucu işlenirken uygula (soru haftası + 1 = maç haftası). answerCode zaten saklanıyor, şema göçü gerekmez.
4) Basından gelen prestij sezonda en çok ±5 olsun (başlangıç değeri, ölçülmeli).
DOSYA: ['<geçici>/aud/lib/press-conferences.ts', '<geçici>/aud/app/(app)/dashboard/press-actions.ts', '<geçici>/aud/app/(app)/dashboard/press-widget.tsx', '<geçici>/aud/lib/jobs/match-day.ts']

--- 13. [eksik] onem 2: Kupa ve dostluk maçı gerçek maç gibi yaşanmıyor
KANIT: Kura 36 kulüpten 16'sını rastgele seçiyor (cup.ts:62). İki menajerli yeni ligde iki insan kulübü de kura dışında kaldı.

Kulübümü kuraya elle sokup oynattım. Kupa maçı lig maçıyla aynı akşam, aynı on birle oynandı. Öncesinde ve sonrasında panoda, maç ekranında ve gazetede tek kelime yok. Bildirim ve hasılat da yok, yalnız skor saklanıyor. Turlar 4, 8, 12 ve 15. günde (cup.ts:32), sezonun son 19 haftasında kupa yok.

Görünüm: 'penaltılarla' yazan kart sütunundan taşıyor. 1440'ta 31 px, 1100'de 48 px, 920'de 93 px. Görüntü: <geçici>/lab/shots-oynanis/a-cup-1440-light.png

Dostluk Maçı maç değil: rakip ve skor yok, oyuncu başına 'Oynat' düğmesi kondisyonu 15 artırıyor. Görüntü: <geçici>/lab/shots-oynanis/dostluk-1440-light.png
ONERI: 1) Kura: insan kulüpleri kesin girsin, kalan yerler rastgele dolsun. Takvim 6, 14, 23 ve 32. gün.
2) Kupa maçının olay, istatistik ve kadro çıktısını fixtures tablosuna division 0, status finished satırı olarak yaz. Maç ekranı ve gazete onu da okuyabilir, şema göçü gerekmez.
3) fixtures okuyan sorgularda division 0 süzülmeli, yoksa kupa maçı averaj ve ikili sonuca karışır. Yerler: dashboard, casus, lig ayarları, bot menajer, maç günü, gazete, sezon devri, kulüp sayfası, profil, maç sorguları.
4) Pano: kupa gününde tarihin altına 'Aynı gece kupa: Sarıyer, Son 16'.
5) Taşma: .col li kuralına grid-template-columns: minmax(0, 1fr) ekle.
6) Bugünkü düğmenin adı 'Kondisyon Çalışması' olsun. Gerçek Dostluk Maçı aynı yolla ligdeki bir menajere karşı oynansın: günde 1, puan ve kart etkisi yok.
DOSYA: ['<geçici>/aud/lib/jobs/cup.ts', '<geçici>/aud/app/(app)/cup/cup.module.css', '<geçici>/aud/app/(app)/squad/actions.ts', '<geçici>/aud/app/(app)/squad/training-panel.tsx', '<geçici>/aud/lib/queries/match.ts', '<geçici>/aud/lib/queries/dashboard.ts', '<geçici>/aud/lib/jobs/newspaper-sections.ts', '<geçici>/aud/lib/jobs/season.ts']

--- 14. [denge] onem 2: Yönetim hedefi 1. Lig'de anlamsız, güven sezon boyunca hiç kıpırdamıyor
KANIT: goalFromPrestige yalnız prestije bakıyor, lige bakmıyor (board.ts:13). Yeni ligde 1. Lig'in 18 kulübünün 18'inde hedef 'Küme düşmemek'. Oysa 1. Lig'den düşme yok, hedef kendiliğinden tutuyor.

1. Lig'i kazanana ne ödül ne kupa var: para yalnız Süper Lig'in ilk dördüne (season.ts:182), şampiyonluk kupası yalnız Süper Lig birincisine gidiyor.

'Küme düşmemek' eşiği eski 16 takımlı ligden kalmış. 14. ve 15. bitiren kurtulduğu hâlde −30 güven alıyor (board.ts:71-72), düşenler 16-18.

Güven yalnız sezon sonunda değişiyor. 34 hafta boyunca pencere aynı '60/100, Sağlam' yazısını gösteriyor.
ONERI: 1) goalFromPrestige(prestige, division): 1. Lig'de prestiji en yüksek 4 kulübe 'promotion' (Süper Lig'e Çıkmak, hedef sıra 3), kalanına 'midtable'. boardSeasonGoal metin kolonu, şema göçü gerekmez. board-banner.tsx içindeki TARGET_RANK'a promotion: 3 ekle.
2) 'survive' eşiğini tablo boyundan hesapla: takım sayısı − 3, yani 15.
3) Haftalık küçük oynama: galibiyet +1, mağlubiyet −1, hedefin 5 sıra gerisindeyken ek −1. 30 altında pano satırına nokta ve 'Yönetim sabırsız' notu.
4) 1. Lig'in ilk üçüne ödül: €8M, €5M, €3M (tahmin, ekonomiyle ölçülmeli). Profil rafına '1. Lig Şampiyonu' kupası.
DOSYA: ['<geçici>/aud/lib/jobs/board.ts', '<geçici>/aud/app/(app)/dashboard/board-banner.tsx', '<geçici>/aud/lib/jobs/season.ts', '<geçici>/aud/lib/jobs/achievements.ts', '<geçici>/aud/lib/economy.ts', '<geçici>/aud/lib/jobs/match-day.ts']

--- 15. [hata] onem 2: Gol krallığı ve En Çok Gol Atan Takım kupası iki ligi karıştırıyor
KANIT: stats.ts oyuncu listelerini lige göre süzmüyor. Süper Lig menajerinin Gol Krallığı'ndaki 10 kişinin 5'i 1. Lig'den. Asist, form ve kart listeleri de aynı. Aynı ekranın Takımlar sekmesi ise yalnız kendi ligini gösteriyor (stats.ts:122). Görüntü: <geçici>/lab/shots-oynanis/r-stats-390-light.png

'En Çok Gol Atan Takım' kupası 1. Lig'den İstanbulspor'a gitti (72 gol). Süper Lig'in en golcüleri 70 golde kaldı ve kupayı alamadı (achievements.ts:105).

Gazetenin golcü ve asist listeleri de iki ligi birlikte sayıyor.
ONERI: 1) stats.ts: oyuncu satırlarını kulübünün division'ına göre süz, başlıktaki gol ve kart toplamını da aynı lige indir.
2) İstatistik başlığına Süper Lig ve 1. Lig geçişi koy, varsayılan oyuncunun kendi ligi.
3) achievements.ts: en golcü takımı her lig için ayrı hesapla, kupayı iki lige de ayrı ver.
4) newspaper.ts: golcü ve asist listesine aynı süzgeci uygula.
DOSYA: ['<geçici>/aud/lib/queries/stats.ts', '<geçici>/aud/app/(app)/stats/page.tsx', '<geçici>/aud/lib/jobs/achievements.ts', '<geçici>/aud/lib/jobs/newspaper.ts']

--- 16. [sunum] onem 2: Gazete tekrara düşüyor, sezon başı ve tablo metinleri yanlış şey söylüyor
KANIT: 33 sayılık sezonda yalnız 3 manşet kalıbı çıktı: 18 kez 'UÇURDU', 10 kez 'FARK ATTI', 5 kez 'NETLİĞİ GÖSTERDİ'. 5 köşe yazısı başlığı 5-9 kez döndü.

33 sayının 21'inde aynı golcü art arda sayılıp 'Bu kadar farklı ayaktan gol gelmesi' dendi. Bir sayıda Dušan Vlahović beş kez yazıyor. Görüntü: <geçici>/lab/shots-oynanis/a-newspaper-1440-light.png

Yanlış cümleler:
- Gençlerbirliği evinde 5-1 kazandı, gazete 'Çaykur Rizespor deplasmanını bir formaliteye çevirdi' dedi (newspaper-prose.ts:161).
- 'Ali Şansalan'ydi' (newspaper-prose.ts:183) ve 'KUPA Fenerbahçe'IN!' (cup.ts:290).
- Sezon başında 'Sezon 2, 0. hafta'. Hiç maç oynanmadan 'Ev sahibi, 18. sırada' ve 'Şampiyonluk, 17 sıra geridesin'.
- Lidere '1. sıradasın, ödül sırasının 17 puan içindesin', bir başkasına '0 puan içindesin' (standings/page.tsx:42).
- Lobi 'Ligi kuran, kodu ana sayfasında bulur' diyor, panoda kod yok (lobby-client.tsx:354).
ONERI: 1) newspaper-prose.ts: golcüleri say, 'Dušan Vlahović (5)' yaz. 'Farklı ayaktan' cümlesi en az 3 ayrı isimde çıksın. 'Deplasmanını' kalıbı yalnız kazanan deplasmandaysa. Hakem cümlesi 'Düdük {referee} hakemindeydi'.
2) newspaper.ts: manşeti olaydan üret: hat-trick, derbi, lider yenildi, son dakika golü, seri. En az 12 kalıp. Kapak önceliği: iki insan menajerin maçı, sonra lider ya da derbi, sonra en farklı skor.
3) cup.ts:290: 'Sezon 3 kupası Fenerbahçe'nin.' Bunun için withSuffix'i ortak dosyaya taşı.
4) Hafta 0: alt başlık 'Sezon 2, sezon başı'. Maç oynanmadan sıra ve 'geridesin' yazma, yalnız hedefi yaz.
5) Puan Durumu: lidere 'Lidersin, en yakın rakibin 3 puan geride'. Fark 0 ise '5. sırayla aynı puandasın'.
6) Lobi: 'Ligi kuran, kodu Sohbet'te ya da Lig Ayarları'nda bulur.'
DOSYA: ['<geçici>/aud/lib/jobs/newspaper-prose.ts', '<geçici>/aud/lib/jobs/newspaper.ts', '<geçici>/aud/lib/jobs/cup.ts', '<geçici>/aud/app/(app)/dashboard/page.tsx', '<geçici>/aud/app/(app)/dashboard/next-match.tsx', '<geçici>/aud/app/(app)/dashboard/board-banner.tsx', '<geçici>/aud/app/(app)/standings/page.tsx', '<geçici>/aud/app/(app)/lobby/lobby-client.tsx']

DOKUNMA "- Açılış sayfası: iki temada ve iki genişlikte temiz, ne olduğu hemen anlaşılıyor.\n- Maç izleme: skorun saklanması, saha, anlatım, 'Sonuca Git' ve maç sonu sekmeleri.\n- Puan Durumu tablosu, kulüp ve oyuncu sayfaları, taktik ekranı.\n- Gazetenin kâğıt görünümü ve sekmeleri. Sorun metinde, tasarımda değil.\n- Boş durum ekranları, form hata mesajları, kodla katılırken yanlış kod mesajı.\n- Profildeki kupa rafı ve finans ekranının düzeni.\n- Beş bölümlü menü ve panodaki 'tek iş' düzeni. Öneriler yeni kart değil, düz satır ekler.\n- Pencerelerde odak yönetimi: Escape kapatıyor, odak düğmeye dönüyor, her öğede halka var.\n- Sohbetin hızı ve hız sınırı mesajı. Lig Ayarları'nda 'Kaydet'in yalnız değişince görünmesi.\n- İşlerin tekrar koşunca iki kez etki etmemesi (hak alma düzeni). Basın cevabını 8 paralel istekle denedim, ödül bir kez verildi."

DENENMEYEN "- Gerçek telefon bildirimi: laboratuvarda anahtar yok, bildirim metinleri sunucu çıktısından okundu.\n- Canlı veritabanı ve canlı işlev süresi. Süreler yerel kopyada ve 5 ms yapay gecikmeyle ölçüldü. Yarıda kesilen devir benzetim, canlıda yaşandığı doğrulanmadı.\n- Maç saatinin kaçması yapılandırmadan okundu; 22:00'lik bir lig 24 saat beklenerek izlenmedi.\n- Safari ve iOS, ekran okuyucu, büyütülmüş yazı.\n- İkiden fazla insan menajerli lig ve gerçek kişilerle kullanım testi.\n- Pazardan satın alma ve kaşifin dönüşü uçtan uca oynanmadı.\n- 390 koyu ve 1440 koyuda bütün ekranlar tek tek denetlenmedi, yalnız önemli akışlara bakıldı.\n- Ödül, bütçe devri, haftalık güven ve prestij sınırı için önerdiğim sayılar başlangıç değeri. Uygulanınca birkaç sezonluk benzetimle ölçülmeli."
