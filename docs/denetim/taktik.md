# taktik denetimi, 6/10

6/10. Temel sağlam: otomatik on bir gerçekten en iyi, dokunarak kurma akışı temiz, kaydedilen on bir maça birebir çıkıyor, ekran sakin. Puanı düşüren: üç yol menajerin emeğini sessizce siliyor (kayıt yükleme, Kayıt A'nın üstüne yazma, diziliş değiştirme). Ekran rakibi hiç göstermiyor ve üç güç sayısı kötü ayarı iyi gösteriyor. İkinci mevkiler neredeyse boş. Değişiklik planı bayatlayınca hiç değişiklik yapılmıyor. 10 için kalan en önemli üç şey: 1) Kayıt, diziliş ve kaydetme akışı hiçbir emeği silmesin, ekrandaki on bir ile sahaya çıkan tek kaynaktan gelsin (bulgu 1-4, 14). 2) Ekran sıradaki rakibi göstersin ve sayıları ona karşı, motorun kendi formülüyle hesaplasın (bulgu 5-7). 3) Mevki modeli dolsun ve seçimlerin karşılığı olsun: ikinci mevkiler, dizilişler arası denge, gerçekten iki yönlü pas ve genişlik ayarı (bulgu 9, 11, 12).

## Ölçümler

Ayarın nötre göre puanı, botların gerçek planlarına karşı, 0. dakika modeli (değer 0 / 4; zayıf rakip, denk, güçlü rakip):
- Mentalite: -0,075/+0,076; -0,022/+0,021; +0,027/-0,030
- Pres: -0,094/+0,093; -0,099/+0,104; -0,060/+0,065 (yorgunluk hariç)
- Tempo: -0,037/+0,037; -0,007/+0,007; +0,019/-0,020
- Savunma hattı: -0,078/+0,157; -0,030/-0,003; +0,043/-0,263
- Pas: -0,015/-0,048; -0,021/-0,049; -0,006/-0,059
- Genişlik: -0,019/+0,024; -0,020/+0,025; -0,019/+0,023
- Sertlik: -0,051/+0,048; -0,070/+0,068; -0,069/+0,069 (kart hariç)

Tam motor, ±0,02:
- 4-2-3-1 ile 3,3,3,2,2,3,2 ayarı: 1,478'e karşı nötr 1,406; bot tipi rakibe 1,407'ye karşı 1,347. 90 dakikalık yorgunluk 11,8'e karşı 9,4. Hafif bir tek doğru cevap var.
- Sertlik 4: maçta 3,35 sarı ve 0,26 kırmızı; nötrde 1,87 ve 0,09.
- Hazır planlar aynı kadroya karşı (Kasımpaşa, nötr 1,378): Tiki-Taka 1,265, Gegenpress 1,248, Kanat 1,247, Kontra 1,216, Otobüs 1,349.

Değişikliğin değeri: taze kadroda ölçülemiyor (1,400-1,414). Yorgun on birde kulübe 1,193, 46'da üç plan 1,176, hiç değişiklik yok 1,125.

Kayıt yükleme 0,80 sn, kaydetme 1,41 sn (40 ms veritabanı gecikmesi).

Mevki sayıları: GK 106, CB 165, LB 68, RB 72, CDM 81, CM 106, AM 65, LW 72, RW 76, ST 107, LM 0, RM 0, CF 0.

## Dokunulmasın

Otomatik on bir (assignSlots, Macar yöntemi): 216 dizilişin 216'sında kendi ölçütüne göre en iyiyi buluyor; motorun puanına göre en iyi on birden kaybı ortalama 0,004-0,005, en çok 0,032 puan. Yavaş ya da eksik değil, değiştirmeyin.

Kaydedilen on birin maça birebir çıkması ve elle yapılan kötü seçime saygı duyulması. Dokun, sonra yerine geçecek olana dokun akışı; seçilen yere göre sıralanan yedekler ve telefonda geri kayma. Fareyle yedekten sahaya ve saha içinde sürükleme. Ayarlarda ok tuşları. 44 px dokunma hedefleri.

Tek dolu düğme, üç sekme ve düz satırlı sakin düzen; iki tema da temiz, konsol hatası ve yatay taşma yok.

Mentalite, tempo ve savunma hattının işaretinin rakibin gücüne göre değişmesi: gerçek karar üretiyor. Pres ve sertliğin bedeli tam motorda yorgunluk ve kartla dengeleniyor (pres 4 1,396, sertlik 4 1,332, nötr 1,378). Yorgunluğun 82 kondisyona kadar etkisiz olması ve kalecinin az yorulması. Planlı değişiklik 1-90 arası her dakikada çalışıyor. parseLineup ve parseSubPlan'ın bozuk kaydı yutması.

## Denenmeyenler

Gerçek telefon ve Safari (yalnız Chromium öykünmesi), gerçek ekran okuyucu, iki sekmeden aynı anda kaydetme, kiralık oyuncular, kupa ve uzatma maçları, end kopyası. Preslerin bir sezona yayılan yorgunluk bedeli ölçülmedi.

Bulgu 11'in power.ts sabitleri ve bulgu 12'nin karşılık terimi yalnız 0. dakika modelinde denendi; uygulayan tam motorla yeniden ölçmeli.

Deneyip önermediklerim: 1) Oyuncu görevi (savun, dengeli, hücum) yalnız ağırlık kaydırarak eklenirse etkisi en çok 0,02 puan; bu hâliyle süs olur. 2) Kanat eşleşmesi motorda yok: sol kanadım çok iyiyken rakibin sağ bekinin zayıf ya da güçlü olması 1,3727'ye karşı 1,3716 puan. Küçük bir terim de kanatları değiştirmeyi anlamlı yapmadı.

Alan dışı gördüğüm: lib/push-dispatch.ts:35 ve 48'de bildirim başlığında emoji var, sahibinin kuralına aykırı.

Rapordaki bilgilerin hiçbiri bellekten gelmiyor.


## 1. Kayıt Yüklemek, Kaydetmeden On Biri Karıştırıyor

Tür: hata, önem: 3

Kanıt: Kayıtlar penceresinden bir kayıt açınca loadTacticPreset (actions.ts:216) dizilişi ve yedi ayarı hemen veritabanına yazıyor. Kayıtlı on bir ise eski dizilişin yer sırasında kalıyor. Motor da kaydı yer sırasıyla okuduğu için maç böyle oynanır (lib/lineup.ts, resolveLineup). Yeniden üretim: 4-3-3'ü A'ya, 3-5-2'yi B'ye kaydet, A'yı aç, kaydetmeden panoya geç, Taktik'e dön. Gördüğüm: Kerem Aktürkoğlu sağ bek (60), Lukaku sağ kanat (70), Becão sol bek (72); güç 80/83/87 yerine 78/81/85; uyarı yok. 36 kulüp ve 30 diziliş çiftinde ortalama 3,8 oyuncu yanlış yerde, maç başına 0,249 puan kayıp, en çok 0,502 (<geçici>/aud/_lab/taktik/scramble.ts). Görüntü: <geçici>/lab/shots-taktik/04-A-geri-don.png

Öneri: 1) tactic-ui.tsx:162 load sunucuya gitmesin. presets zaten istemcide: kaydı yalnız ekrana uygula ve dirty yap; yazan tek şey Taktiği Kaydet olsun. loadTacticPreset ile hiçbir yerden çağrılmayan saveTactics (actions.ts:60) silinsin. 2) Emniyet: lineupJson'a isteğe bağlı f alanı (on birin hangi dizilişe göre sıralandığı) ekle. resolveLineup ve page.tsx, f kulübün dizilişinden farklıysa sırayı yok sayıp assignSlots ile yeniden yerleştirsin. Eski kayıtta f yoktur, bugünkü gibi okunur.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/actions.ts, /home/user/elevenforge/app/(app)/tactic/page.tsx, /home/user/elevenforge/lib/lineup.ts


## 2. Kaydet, Her Açılışta Kayıt A'nın Üstüne Yazıyor

Tür: hata, önem: 3

Kanıt: Ekran hangi kaydın açık olduğunu bilmiyor, hep Kayıt A ile açılıyor (tactic-ui.tsx:60, useState(0)). Yeniden üretim: A = 4-3-3, B = 3-5-2. B'yi aç, kaydet, sayfayı yenile: ekranda 3-5-2 var ama düğme Kayıt A diyor. Genişliği değiştirip kaydet: A 3-5-2, B 3-5-2. İlk A kayboldu, uyarı yok. Her kaydetme bir yuvayı eziyor. Pencerede yalnız diziliş yazıyor; kaydın adı yok, silinemiyor, on biri içermiyor. Görüntü: <geçici>/lab/shots-taktik/04-kayit-pencere.png

Öneri: Taktiği Kaydet yalnız etkin taktiği yazsın, yuvalara dokunmasın. Kayıtlar penceresinde her satırda iki açık eylem olsun: Aç ve Buraya Kaydet; dolu yuvada üstüne yazmadan önce sorsun. tacticPresets JSON öğesine isteğe bağlı name ve xi alanları ekle, eski kayıtlar bunlar olmadan açılır. Üstteki düğme yalnız Kayıtlar desin. Satırda ad, diziliş ve varsa hazır plan adı yazsın.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/actions.ts


## 3. Diziliş Değişince Elle Kurulan On Bir Siliniyor

Tür: hata, önem: 3

Kanıt: changeFormation (tactic-ui.tsx:112-118) her değişimde assignStarters(squad, next) çağırıp on biri baştan kuruyor. Yeniden üretim: Sidiki Chérif'i (69) santrfora koy, 4-4-2'ye geç, 4-3-3'e dön: Chérif yok, Muriqi var. Hazır Plan seçmek de aynı şeyi yapıyor (satır 356). Bir dizilişe bakıp vazgeçmek bile emeği siliyor. Tersine, en iyi on biri diz diyen bir düğme yok; tek yol dizilişi değiştirip geri almak.

Öneri: 1) changeFormation önce eldeki on biri yeni yerlere dağıtsın: assignSlots(oynayabilen starters, FORMATIONS[next], ratingAt). Yalnız boş kalan yeri kadrodan doldursun. 2) Yedekler sekmesinin başına düz metin düğmesi: En İyi On Biri Diz (bugünkü assignStarters). 3) Bu düğmeden ve hazır plandan sonra bildirimde Geri Al olsun.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/formations.ts


## 4. Ekrandaki On Bir, Sahaya Çıkan On Bir Olmayabiliyor

Tür: hata, önem: 3

Kanıt: Fenerbahçe'de santrforu sakat, sağ beki cezalı yaptım, bir stoperi sattım. Ekran Lukaku ve Semedo'yu sahada, stoperde Söyüncü'yü gösteriyor, düğme Kaydedildi diyor. Motor Muriqi, Müldür ve Oosterwolde'yi oynatıyor. Sebep: motor boş yeri doldururken kayıtlı yedeğe 2 puan ekliyor (lib/lineup.ts:116), ekranın startersFromSaved'i eklemiyor. Bir ya da iki oyuncunun eksildiği 2376 durumda iki on bir %18 farklı (fillgap.ts). Güç sayıları sakatı da sayıyor: üç sayının toplamı ortalama 1,4, en çok 7,2 puan yüksek. Tek işaret 22 px simge; süresi ve yerine kimin oynayacağı yok. On birde olmayan sakat ekranda hiç görünmüyor. Görüntü: <geçici>/lab/shots-taktik/09-sakat-full.png

Öneri: Tek kaynak: page.tsx resolveLineup'ı çağırıp on biri ve yedekleri ekrana versin; startersFromSaved kalksın. Ya da kayıtlı yedeğe verilen +2'yi kaldır: denedim, 2376 durumun hepsinde ekran ile motor aynı oldu (lineupfix.ts). Oynayamayan oyuncunun yerinde çıkacak kişi görünsün, altında düz satır: Lukaku sakat, 6 gün. Yerine Muriqi oynar. Süre hazır: loadSquad outFor alanını zaten veriyor. Güç bu on birle hesaplansın. Yedeklerin sonuna Oynayamayanlar bölümü (ad, sebep, süre).

Dosyalar: /home/user/elevenforge/app/(app)/tactic/page.tsx, /home/user/elevenforge/app/(app)/tactic/formations.ts, /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/lib/lineup.ts


## 5. Sıradaki Rakip Taktik Ekranında Yok

Tür: eksik, önem: 3

Kanıt: Pano rakibi ve 1 milyon euroluk casus raporunu gösteriyor; taktik ekranında ikisi de yok. Oysa ayar metinleri rakibe göre konuşuyor (Arkanda hızlı forvet varsa cezalandırılırsın). Bilginin değeri, 122 eşleşme ve botların gerçek planları (infovalue.ts): herkese tek en iyi plan 1,464 puan; rakibin kadrosu ve dizilişi bilinince 1,510; ayarları da bilinince 1,520. Yani ücretsiz bilgi 0,046, casus yalnız 0,010 ekliyor. En belirleyici ayar savunma hattı: Çok Yüksek, zayıf rakibe +0,157, güçlü rakibe -0,263. Casus raporu da bayatlıyor: rapor fikstür başına bir kez saklanıyor, bot ise günlük görevde maçtan hemen önce planını yeniden kuruyor. 34 botun %79-94'ünde en az bir ayar değişti (ortalama 2,1-2,5 ayar), dizilişi değişen %0-6 (spystale.ts).

Öneri: loadNextFixturePreview (lib/queries/match.ts:231) hazır; tactic/page.tsx'te kullan, rakip için resolveLineup ve teamPower ekle. Başlığın altına tek düz satır: Sıradaki rakip Kocaelispor, deplasman, salı 21:00. Son maçta 4-2-3-1. Ardından en çok iki ipucu, yalnız motorun gerçekten okuduğu şeylerden: forvet hızı ile savunma hızı farkı (attackPace, defencePace), güç farkı, orta sahadaki adam sayısı. Kanat oyuncusu eşleşmesi önerme: motor okumuyor. Casus alındıysa ayarları aynı yerde göster ve raporu güncel plandan oku; ya da botların planı maçtan hemen sonra kurulup sıradaki maça kadar sabit kalsın.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/page.tsx, /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/lib/queries/match.ts, /home/user/elevenforge/app/(app)/dashboard/spy-actions.ts, /home/user/elevenforge/lib/ai/manager.ts


## 6. Savunma, Orta Saha ve Hücum Sayıları Yanlış Yöne Götürüyor

Tür: hata, önem: 3

Kanıt: powerOf (tactic-ui.tsx:512) yalnız kendi takımını hesaplıyor. Motorun rakibe göre kestiği bedeller (lineExposure, pressExposure, zoneEdge, wingEdge; lib/engine/match.ts, reprice) ekranda yok. Fenerbahçe'de Savunma Hattı en sola ve en sağa çekilince Orta Saha 79'dan 91'e çıkıyor, Savunma 89'da kalıyor; Pres Orta Saha'yı 80'den 91'e bedelsiz çıkarıyor. Ekrandaki toplamı en yüksek yapan ayar (mentalite 4, pres 4, tempo 0, hat 4, pas 2, genişlik 0, sertlik 4) 89/97/90 gösteriyor. Gerçek motorda 4000 maç, ±0,021: bu ayar 1,297, nötr 1,357; ikinci eşleşmede 1,167'ye karşı 1,317. Diziliş de fark etmiyor gibi görünüyor: 4-3-3 89/85/86, 5-3-2 89/85/85, 4-4-2 89/84/85. Betikler: greedy.ts, simdials.ts.

Öneri: reprice içindeki rakibe göre hesabı lib/engine/power.ts'e saf fonksiyon olarak çıkar (iki TeamPower ve iki taktik alır, beklenen golü döndürür); hem match.ts hem ekran onu kullansın. Ekranda aynı yerde kalsın ama sıradaki rakibe göre fark yazsın: Savunma -2, Orta Saha +3, Hücum +1 ya da Beklenen Gol 1,6 - 1,3. Ayar oynayınca bu sayı oynasın. Rakip yoksa bugünkü hâli göster.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/lib/engine/power.ts, /home/user/elevenforge/lib/engine/match.ts


## 7. Ayarın Etkisi Dizüstünde Ekranın Dışında Kalıyor

Tür: sunum, önem: 3

Kanıt: Oyun Planı sekmesinde etki metni y=970-1034, güç sayıları y=1018-1048. Masaüstü ölçülerinde bu konum değişmiyor. 1366x768, 1440x900 ve 1536x864'te ayarı değiştiren hiçbir sonuç görmüyor; yalnız 1920x1080'de görünüyor. 390x844'te son ayara dokununca güç sayıları y=-139'da kalıyor. Dokunulan ilk ayardan sonra yorgunluk ve kart riski satırı da kaybolup genel cümleye dönüyor (tactic-ui.tsx:356-362). Cümle bozuk: Sertlik arttıkça ikili mücadele ve savunma sağlamlığı. Görüntüler: <geçici>/lab/shots-taktik/03-dial-1366.png ve <geçici>/lab/shots-taktik/17-390-ayar.png

Öneri: 1) Etki satırını dokunulan ayarın hemen altına al (DialControl içinde, aria-live kalsın). Kalıp: Kazancı: ... Bedeli: ... 2) Güç satırını Oyun Planı sekmesinin en üstüne taşı, telefonda ayarlar kayarken üstte sabit kalsın. 3) Yorgunluk ve kart riski hep görünsün. 4) Masaüstünde saha yüksekliğini pencereye bağla (tahmin: max-height calc(100dvh - 300px), en-boy oranı korunur); böylece saha, sayılar ve ayarlar 768 px yükseklikte birlikte sığar.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/tactic.module.css, /home/user/elevenforge/lib/tactics.ts


## 8. Sahadaki Sayı Oyuncunun O Günkü Değeri Değil

Tür: sunum, önem: 3

Kanıt: PitchPlayer (tactic-ui.tsx:441) uyumu iyi oyuncuda genel gücü yazıyor, yedek listesi ise yer seçiliyken yorgunluk dahil yer değerini. İki sayı karşılaştırılamıyor. two kopyasında 396 on bir oyuncusunun %19'unda fark 3 ve üstü, %7'sinde 5 ve üstü; en çok 11 (Trossard ekranda 84, motorda 73, kondisyon 38). Fenerbahçe'nin en iyi 16 oyuncusunun 14'ünün kondisyonu 78'in altında ama sahada hiçbir iz yok: Lukaku kondisyon 54, ekranda 84, motorda 77. Yorgun yazısı yalnız yedek satırında, 75 altında çıkıyor. Ekran okuyucu etiketi de genel gücü söylüyor: Yunus Akgün sahada 72, etikette 78 (satır 256). Betik: shown.ts.

Öneri: Sahada her zaman ratingAt(player, role) yaz. Değer genel gücün altındaysa sayı yorgunlukta soluk, yanlış mevkide bugünkü amber olsun. Oyuncu seçilince alttaki çubuk söylesin: Lukaku, santrforda 77, kondisyonu 54. Yerine kim geçsin? aria-label aynı değeri, kondisyonu ve sakatlığı okusun. Yeni simge ya da kart gerekmez.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/tactic.module.css


## 9. İkinci Mevki 918 Oyuncunun 906'sında Boş

Tür: eksik, önem: 3

Kanıt: secondaryRoles yalnız 12 oyuncuda dolu, hepsi Fenerbahçe'de (lib/league-setup.ts:31 el listesi, satır 107). Listede iki ad paketle tutmuyor: Mateo Guendouzi yerine Mattéo Guendouzi, Sidiki Cherif yerine Sidiki Chérif. Üçünde oyuncunun kendi mevkisi yeniden yazılı (Talisca, Oosterwolde, İsmail Yüksek). rollSecondaryRoles (lib/player-gen.ts:84) yalnız gözlemci, altyapı ve pazar oyuncusunda çalışıyor. Ayrıca ligde hiç LM, RM ve CF yok; 4-4-2, 3-5-2 ve 4-1-4-1 iki kanat orta saha istiyor, CF ise hiçbir dizilişte yer almıyor. Sonuç: çok yönlü oyuncu diye bir şey yok, mevki kararı yalnız ana mevkiye bakıyor.

Öneri: Göç yok, canlı veriye yazma yok: lib/formations.ts içindeki secondaries() boş listeyi okurken türetsin. Kural: rol havuzu (CB: RB, LB, CDM; LW: LM, RW, ST; ST: CF, LW, RW gibi), nitelik uyumu ve oyuncu kimliğinin özeti; %28 hiç, %54 bir, %18 iki mevki. Denedim (<geçici>/aud/_lab/taktik/secderive.ts): 583 oyuncu en az bir ikinci mevki alıyor, 66 LM, 55 RM ve 67 CF çıkıyor. Ekran ile motor aynı sonucu versin diye rated() ve slotScore() kimlik ve nitelikleri de geçirsin, loadSquad aynı fonksiyonu kullansın. Yeni liglerde packPlayerRows rollSecondaryRoles çağırsın. El listesindeki adları düzelt, kendi mevkisini ele.

Dosyalar: /home/user/elevenforge/lib/formations.ts, /home/user/elevenforge/lib/league-setup.ts, /home/user/elevenforge/lib/player-gen.ts, /home/user/elevenforge/lib/queries/squad.ts, /home/user/elevenforge/app/(app)/tactic/formations.ts


## 10. Değişiklik Planı Kulübeyi Kapatıyor, Bayatlayınca Kimse Değişmiyor

Tür: hata, önem: 3

Kanıt: 1) Tek bir plan satırı bütün otomatik değişiklikleri kapatıyor (match.ts:716): maç başına değişiklik 3,04'ten 1,09'a iniyor (3000 maç). 2) Çıkan oyuncu on birde değilse, sakatsa ya da satıldıysa plan sessizce atlanıyor, maç başına 0,10 değişiklik kalıyor. Yorgun on birde (kondisyon 60) bedeli: kulübe 1,193, değişiklik yok 1,125 puan (±0,023, subvalue.ts). 3) Dokuz yedekte olmayan oyuncu planla oyuna giriyor (match.ts:706, s.squad.find). 4) Satılmış oyuncu planda kalınca seçici boş görünüyor ve kaydetme Bu oyuncu senin kadronda değil diye düşüyor; hangisi olduğu yazmıyor. 5) Çıkan listesi yedekleri, giren listesi ilk on biri ve sakatları da sunuyor. Stopere forvet yazınca onun stoper oynayacağı (değeri 46) söylenmiyor. 6) Ekran 3 hak veriyor, motor 5. Görüntü: <geçici>/lab/shots-taktik/09-kayit-hata.png

Öneri: Motor: benchChanges, planda adı geçenlere dokunmadan ve plana ayrılan hakları saklayarak çalışsın. Dakika gelince çıkan ya da giren uygun değilse aynı yer için cover() seçsin. Giren yalnız maç kadrosundan olsun; planda adı geçen oyuncu dokuz yedeğe alınsın. Ekran: çıkan yalnız ilk on bir, giren yalnız oynayabilen yedekler; seçenekte o yerdeki değeri yazsın (Muriqi, santrforda 79). page.tsx:40 planı kadroya göre süzsün. Boşken tek satır, Değişiklik Ekle ile 5'e kadar. Derinlik için aynı JSON'a isteğe bağlı when alanı: Her Durumda, Gerideysek, Öndeysek; alan yoksa her durumda sayılır.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/sub-plan.ts, /home/user/elevenforge/lib/lineup.ts, /home/user/elevenforge/app/(app)/tactic/sub-plan.tsx, /home/user/elevenforge/app/(app)/tactic/page.tsx, /home/user/elevenforge/app/(app)/tactic/actions.ts


## 11. Direkt Pas, Genişlik ve İki Hazır Plan Tuzak

Tür: denge, önem: 2

Kanıt: Metin, uzun top zayıf orta sahayı devre dışı bırakır, hızlı forveti besler diyor. Ölçüm tersini söylüyor: Uzun Top zayıf rakibe -0,048, denge -0,049, güçlüye -0,059 puan; orta sahası 12 puan zayıf kadroda bile -0,055 (bygroup.ts, claims.ts). Yalnız agresif prese karşı +0,028. Botlar da kullanmıyor: 34 botun üçü. Genişlik tek doğru cevap: Kanat Oyunu her grupta +0,023 ile +0,025, kanatları 15 puan zayıf takımda bile +0,010. Tam motorda hazır planlar (3000 maç, ±0,024): nötr 1,416, Kanat Bindirmesi 1,225. Gegenpress'e karşı nötr 1,432, Kontra Atak 1,246. Adı güzel planı seçen menajer puan kaybediyor.

Öneri: power.ts (denendi, claims2.ts C ve claims3.ts G satırları): direkt pasın orta saha bedeli 3 yerine 1, paceShare çarpanı 0,14 yerine 0,26, midShare kayması 0,15 yerine 0,18, alt sınır 0,08 yerine 0,05. Sonuç: orta sahası zayıf +0,018, hızlı forvetle +0,050, orta sahası güçlü -0,047, agresif prese karşı +0,104. Genişlik için hücumdan widthPull * 1,1 düş: güçlü kanat +0,036, zayıf kanat -0,014, ortalama kadro +0,001. tactics.ts: Kontra Atak 4-2-3-1 ve 1,2,4,1,4,3,2; Kanat Bindirmesi 4-3-3 ve 3,3,3,2,2,4,2 (sıra: mentalite, pres, tempo, hat, pas, genişlik, sertlik). Bugünkü sabitlerle tam motorda 1,495 ve 1,405 verdiler. Sabitler değişince ikisini yeniden ölç.

Dosyalar: /home/user/elevenforge/lib/engine/power.ts, /home/user/elevenforge/lib/tactics.ts


## 12. Dizilişlerin Birbirine Karşılığı Yok

Tür: denge, önem: 2

Kanıt: Aynı kadroyla ortalama puan: 4-2-3-1 1,397, 4-3-3 1,395, 5-3-2 1,368, 3-5-2 1,338, 4-4-2 1,335, 4-1-4-1 1,327. İlk ikisi, diğer dördünden her rakip dizilişe karşı daha iyi (shapes.ts). Rakibe en iyi cevap 122 eşleşmede: 4-2-3-1 45, 4-3-3 39, 5-3-2 29, 4-4-2 7, 3-5-2 2, 4-1-4-1 0. Orta saha ölçeğini büyütmek çözmüyor: 1'den 5'e çıkınca yalnız kazanan değişiyor, 4-1-4-1 herkesi yeniyor (formbal.ts). Futboldaki iki santrfora üç stoper gibi karşılıklar motorda yok.

Öneri: reprice'a küçük bir sayı eşleşmesi ekle (denendi, <geçici>/aud/_lab/taktik/counter-show.ts ilk satır): fark = rakip stoper - benim santrfor. Fark 0 ise hücum +2; 2 ise hücum -1 ve fazla stoperi olanın orta sahası -2. Merkez adam farkı orta sahaya 1,5 x tanh(fark), kanat adam farkı hücuma 1 x tanh(fark/2). Eşitleme, hücum puanı: 4-3-3 -0,7, 4-4-2 +0,5, 4-2-3-1 -0,8, 4-1-4-1 +0,4, 3-5-2 +0,5, 5-3-2 +0,1. Sonuç: altı diziliş de ortalama 1,360. 4-4-2 dörtlü savunmalara, 3-5-2 ve 5-3-2 de 4-4-2'ye, 4-2-3-1 ise 3-5-2'ye üstün. Bu deneme 0. dakika modelinde ve LW, RW oyuncusu kanat orta sahayı ikinci mevki sayarak yapıldı; tam motorla doğrula. Sonra yeni diziliş: 4-3-1-2 (1,391), 4-2-2-2 (1,382), 3-4-3 (1,348), CF kullanan 4-4-1-1 (1,337), 5-4-1 (1,334). Altıdan fazlası telefonda sığmaz, satırı seçiciye çevir. Diziliş listesi actions.ts ve page.tsx'te elle tekrar yazılı; FORMATION_KEYS kullan.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/engine/power.ts, /home/user/elevenforge/lib/formations.ts, /home/user/elevenforge/app/(app)/tactic/actions.ts, /home/user/elevenforge/app/(app)/tactic/page.tsx


## 13. Dokuz Kişilik Yedek Kulübesi Görünmüyor ve Seçilemiyor

Tür: hata, önem: 2

Kanıt: Ekran on bir dışındaki herkesi (yaklaşık 19 kişi) tek listede gösteriyor, motor yalnız dokuzunu maça götürüyor (lib/lineup.ts:131). Hangi dokuzun gittiği yazmıyor. Kaydedince ilk dokuz menajere sorulmadan donuyor (tactic-ui.tsx:188). Sonradan gelen ya da sakatlıktan dönen oyuncu bu dokuzun arkasına düşüyor: takımın en iyisinden 3 puan iyi yeni oyuncu, 36 kulübün 36'sında ne on birde ne yedekte (benchmiss.ts). Otomatik dokuz yalnız genel güce bakıyor: 23 kulüpte sol bekin, 17 kulüpte sağ bekin doğal yedeği yok (benchcover.ts).

Öneri: Yedekler sekmesini iki düz bölüme ayır: Maç Kadrosu ve Evde Kalanlar. Var olan dokun, sonra yerine geçecek olana dokun akışı iki bölüm arasında da çalışsın. Menajer yedeği elle değiştirmediyse donmasın: lineupJson'a isteğe bağlı benchPicked alanı koy, yoksa resolveLineup dokuzu her maç yeniden seçsin (denedim, yeni yıldız 36/36 kulüpte yedeğe giriyor). Otomatik seçim: bir kaleci ve her yerin en iyi yedeğini kapsayan sekiz oyuncu; açgözlü seçim benchcover.ts içinde hazır.

Dosyalar: /home/user/elevenforge/lib/lineup.ts, /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/lineup-actions.ts


## 14. Kaydetme Üç Ayrı İstek, Çıkışta Uyarı Yok

Tür: hata, önem: 2

Kanıt: save (tactic-ui.tsx:182-208) üç sunucu eylemini sırayla bekliyor ve her biri sayfayı yeniden kuruyor. 40 ms veritabanı gecikmesinde 1,41 sn masaüstü, 1,39 sn telefon. Üçüncüsü düşünce ekran Kaydedilemedi diyor ama diziliş ve on bir çoktan yazılmış oluyor. Kaydetmeden Lig ya da Transfer'e dokununca uyarı çıkmıyor, dönünce değişiklik yok. 390x844'te son ayardayken Kaydet düğmesi ekranın 757 px üstünde. Hiç diziliş kaydetmemiş menajere de Kaydedildi yazıyor.

Öneri: Tek eylem saveTactic (diziliş, ayarlar, on bir, yedekler, plan) ve clubs tablosuna tek update: ya hepsi yazılır ya hiçbiri; tahminen süre üçte bire iner. Kaydedilmemiş değişiklik varken telefonda altta sabit çubukta Taktiği Kaydet göster (var olan dock deseni); masaüstünde yeri aynı kalsın. Taslağı sessionStorage'da kulüp kimliğiyle tut; dönünce tek satır: Kaydedilmemiş değişikliklerin duruyor, Kaydet ya da Vazgeç. Kayıt yoksa düğme yerine Otomatik Diziliyor yaz.

Dosyalar: /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/actions.ts, /home/user/elevenforge/app/(app)/tactic/lineup-actions.ts, /home/user/elevenforge/app/(app)/tactic/tactic.module.css


## 15. Kaptan ve Duran Top Sorumluları Yok

Tür: eksik, önem: 2

Kanıt: Kodda kaptan kavramı hiç yok (lib ve app içinde arama boş). Penaltıyı en yüksek şut, frikiği şut ve pas toplamı en yüksek oyuncu otomatik atıyor (match.ts:501-505); kim olduğu hiçbir ekranda yazmıyor. Penaltı olayı maç başına 0,14 kez geçiyor, gollerin %4,1'i penaltıdan (1200 maç, setpiece.ts). Otomatik seçim zaten en iyi atıcı olduğu için seçmek puan kazandırmaz; değeri kimlik ve beklentidir. Football Manager'dan gelen biri bunu ilk gün arar.

Öneri: lineupJson'a isteğe bağlı roles alanı: captain, penalty, freeKick, corner. parseLineup bunu okusun, eski kayıtta boş kalsın. Ekran: Değişiklikler sekmesinin altında dört düz satır, varsayılan değer görünsün: Penaltı, Greenwood (otomatik). Motor: shoot() seçilen oyuncu sahadaysa onu kullansın, değilse bugünkü kural. Kaptana küçük ama gerçek bir iş (tahmin, ölçülmedi): takım morali ortalamasında morali iki oyuncu ağırlığında sayılsın. Maç ekranında kaptanın adının yanında (K) yeter.

Dosyalar: /home/user/elevenforge/lib/lineup.ts, /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/engine/power.ts, /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/lineup-actions.ts


## 16. Telefonda Adlar Çakışıyor, Klavye Akışı Uzun

Tür: sunum, önem: 2

Kanıt: 390 px'te 3-5-2: Leroy Sané 77 ile Gündoğan 83 üst üste biniyor, orta stoperin adı kalecinin formasına giriyor. Galatasaray'da 3-5-2'de 4 çakışma var; 4-1-4-1 ve 5-3-2'de birer. 360 px'te diziliş satırı 361 px içerik, 328 px görünür: 5-3-2 yarım kalıyor. Klavye: oyuncu seçildikten sonra ilk yedeğe 13 Tab, Escape seçimi bırakmıyor, sekmelerde ok tuşu çalışmıyor. Sahadaki oyuncuyu fareyle yedek satırına bırakmak hiçbir şey yapmıyor. Görüntü: <geçici>/lab/shots-taktik/16-390-3-5-2.png

Öneri: lib/formations.ts koordinatları (tarayıcıda denendi: 390 px'te iki takım ve altı dizilişte çakışma sıfır, 360 px'te yalnız 3-5-2'de kenarda küçük temas). 3-5-2: GK 50,90; CB 24,71 / 50,75 / 76,71; LM 14,45; CM 31,52; CDM 50,59; CM 69,52; RM 86,45; ST 33,22 / 67,22. 4-1-4-1: CDM 50,59; LM 16,37; CM 34,44 / 66,44; RM 84,37. 5-3-2: LB 13,62; CB 28,71 / 50,76 / 72,71; RB 87,62; CM 28,47 / 72,47; ST 33,22 / 67,22. Bütün altı dizilişin denenen değerleri <geçici>/lab/taktik-out/s18.js içinde. Oyuncu Enter ile seçilince odak ilk uygun yedeğe geçsin, Escape bıraksın, sekmelerde ok tuşu çalışsın, yedek satırına onDrop eklensin. Sonuç: <geçici>/lab/shots-taktik/18-390-3-5-2-oneri.png

Dosyalar: /home/user/elevenforge/lib/formations.ts, /home/user/elevenforge/app/(app)/tactic/tactic-ui.tsx, /home/user/elevenforge/app/(app)/tactic/tactic.module.css
