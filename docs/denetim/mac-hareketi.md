# mac-hareketi denetimi, 4/10

Kayıt doğru (pas ve şut noktaları motordan geliyor), oynatım 60 kare/sn ve ekran sakin. Ama hareketin kendisi futbola benzemiyor: kaleci çizgisinden 16 m önde duruyor, 22 oyuncu her olayda ışınlanıyor, saha sürenin %53'ünde tamamen donuk, golden sonra santra yok, yeşil formalı takımlar çimde kayboluyor.
10 için kalan en önemli 3 şey:
1) CSS geçişi yerine her kare hesaplanan konum modeli: blok kayması, pres, kaleci açısı, hız tavanı, kesme. Ölçülmüş prototip hazır: <geçici>/aud/_lab/mac-hareketi/hareket.ts
2) Doğru dizilişler: santra, penaltı, baraj, korner; golü yiyen başlar.
3) Motor kaydı: ceza sahası dışından şut, serbest vuruş yeri, korner ve kart konumu, takım taktiklerinin lineupsJson'a yazılması.

## Ölçümler

Bugün → prototip. Hız ve donma bugünde 6 canlı maç, yerleşim 17 kayıtlı maç; prototip 18 kayıtlı maç, betikle.
Oyuncu hızı p50/p90/p99 m/sn: 6,6/77/208 → 7,4/12,7/18,4
Top hızı p50/p90/p99 m/sn: 44/124/376 → 27/48/52
Her şey donuk: %52,8 → %0
Top duruyor: %55,4 → %15,3
Kaleci çizgiden (şut anı): 16,4 → 1,6 m
Kurtarışta kaleci-top: 14,4 → 0,2 m
Savunmacı kaleciden geride: 170/363 → 10/379
Şutta en yakın savunmacı: 7,5 → 3,6 m
Ceza sahasında hücum/savunma: 1,8/1,2 → 2,1/4,8
Ofsayt görünen pas: %59 → %3,7 (20 benzetim maçında %8)
Üst üste çift: olay başına 0,94 → kare başına 0,58
Takım boyu: hep 45 m → hücumda 36,8, savunmada 33,3 m
Genişlik: hep 36,6 m → hücumda 42, savunmada 35,6 m
Savunma hattı (top kaleye 0-20 / 35-52 / 75+ m): 14,7 / 30,6 / 51,7 m (prototip, ortanca)
1x süre, aynı 12 benzetim maçı: 88 → 113 sn
İşlemci, ana iş parçacığı: masaüstü 1x 41,9 → 41,4 ms/sn; telefon boyu 4x 200 → 227 ms/sn. Kare p50 16,7 ms, uzun görev 1 → 0

## Dokunulmasın

- Kayıtlı pas ve şut noktalarının birebir çizilmesi; yazının ve skorun toptan SONRA gelmesi (landed).
- Aynı maçın her izleyişte aynı oynaması. Yeni modelde de Math.random kullanılmasın.
- Yalnız transform ve opacity ile hareket, 60 kare/sn.
- Kendiliğinden başlamama, skorun izlenene kadar sır kalması, hareketi azaltan kullanıcıda oynatmanın atlanması.
- Yeri kayıtlı olmayan eski maçta sahanın uydurulmaması.
- Sakin görünüm: tek isim etiketi, tek cümle, altta ince nabız çizgisi. Isı haritası, sayaç ya da kart eklenmesin.
- Ev sahibinin iki yarıda da solda kalması: gerçekte taraf değişir ama okunurluk için doğru seçim.
- Kalecinin kare noktası ve golde kulüp renginin sahayı kaplaması; yalnız zamanlaması değişsin.
- Telefondaki 105/70 oranı ve 12 px noktalar.

## Denenmeyenler

- 2x ve 4x hızda konum örneklemesi yapılmadı, yalnız 1x.
- Prototip gerçek React sayfasına bağlanmadı; tek başına HTML gösteriminde ve betikle sınandı. Açık tema denenmedi.
- Prototipte değişiklik koşusu gözle doğrulanmadı. Kırmızı kart sonrası 10 kişinin boşluğu kapatması modelde yok.
- Şut mesafesi formülü motorda koşulmadı, yalnız dağılımı benzetildi. Gol, xG ve anlatım sayısı yeniden ölçülmeli.
- Kupa uzatması ve penaltı serisi izlenmedi. Taç ve aut atışı motorda hiç yok; öneriye de alınmadı.
- Safari, Firefox ve gerçek telefon denenmedi. Grafik işlemci maliyeti başsız tarayıcıda ölçülemedi.
- Makine ölçüm sırasında yüklüydü (yük 8-15); işlemci sayıları iş parçacığı süresiyle alındı, küçük farklar anlamlı değil.
- Gerçek futbol değerleri (sprint hızı, şut mesafesi, dışarıdan şut oranı) genel bilgiden, kaynakla doğrulanmadı.
- Satır numaraları denetim kopyasından alındı.
- İki sunucum durduruldu, kaynak dosya değiştirilmedi.


## 1. Kaleci kaleyi boş bırakıyor, kurtarışlar ondan 14 m uzakta oluyor

Tür: hata, önem: 3

Kanıt: 363 kayıtlı şutta kaleci, şut anında çizgisinden ort 16,4 m önde (p10 16,1, p90 16,8). 117 kurtarışta top ile kaleci arası ort 14,4 m, en az 13,8 m. 170/363 şutta en gerideki savunmacı kalecinin de gerisinde. 120 benzetim maçındaki 702 kurtarışta sonuç aynı.
Kök neden: pitch.tsx:79-84. Kaleci de `own*0.82 + 9` formülüyle yerleşiyor ve şuta tepki vermiyor.
Görüntü: <geçici>/lab/shots-mac-hareketi/eski-mid-4-save-counter.png (top kalecinin içinden geçiyor), <geçici>/lab/shots-mac-hareketi/canli-amed-1440.png
Yeniden üretim: aud klasöründe `npx tsx _lab/mac-hareketi/yapi.ts ../lab/mh/fx-two.json ../lab/mh/fx-mid.json ../lab/mh/fx-end.json`

Öneri: Kaleci ayrı formülle yerleşsin (metre; bu = topun kendi kalesine uzaklığı, bw = topun yanal yeri 0-68):
- Çizgiden uzaklık g = clamp(0.9 + 0.085*(bu-1.5) + (bu>50 ? 0.8*(savunmaHattı-2) : 0), 0.9, 13)
- Yanal yer = 34 + clamp((bw-34)*min(0.6, g/(bu-1.5)), -4.5, 4.5)
- Şut sırasında `end` noktasına kayar: kurtarışta yetişir (oran 1), golde yarı yolda kalır (0,5), dışarı giden topta 0,7. Penaltı golünde ters köşeye gider.
Prototipte ölçülen (18 maç): çizgiden 1,6 m, kurtarışta topla arası 0,2 m.

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, <geçici>/aud/_lab/mac-hareketi/hareket.ts


## 2. 22 oyuncu ve top her olayda ışınlanıyor

Tür: hata, önem: 3

Kanıt: 6 canlı maçta ekrandaki oyuncu hızı p50 6,6, p90 77, p99 208 m/sn. Top p90 124, p99 376 m/sn. Hareket süresinin ~%40'ı 12 m/sn üstünde. (Gerçek sprint 9-10 m/sn, genel bilgi.)
Olaydan olaya topsuz oyuncu ort 15,5 m (p90 30,7), topa dokunacak oyuncu ort 32,6 m (p90 56, en çok 85) yer değiştiriyor ve hepsi 700 ms'de bitiyor. Şutu atacak adam olay başlar başlamaz şut noktasına gidip topu orada bekliyor.
Kök neden: pitch.tsx:75-86 her olayda tek hedef veriyor; pitch.module.css `.dot` geçişi sabit 700 ms.
Görüntü: <geçici>/lab/shots-mac-hareketi/eski-end-35-save-open.png

Öneri: CSS geçişini kaldır, her kare hız tavanlı yönelim uygula: v = min(tavan, uzaklık*2), ivme 36 m/sn² (zamanlı koşuda 110). Tavanlar ekran saniyesiyle: yürüyüş 10,5, geri dönüş 13-16, topa koşu 21 m/sn (futbol süresinin ~2,4 katı).
Dokunacak oyuncu noktaya top ile AYNI anda varır; pas çıkana kadar son adamın hizasında bekler.
Topun ayakları (1x): yerden pas 27, havadan 34, çalım 18, şut 45 m/sn, kontrol 130 ms, genel tavan 52 m/sn.
İki kayıt arası 2 dakikadan uzunsa ya da top yetişemiyorsa kısa kesme yap: 130 ms solma, yeni diziliş, 170 ms açılma. Kimse sahayı baştan başa uçmaz.
Prototipte: oyuncu p99 18,4 m/sn, top p99 52 m/sn. Örnek: <geçici>/lab/shots-mac-hareketi/yeni-mid-4-save-counter.png

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/pitch.module.css, <geçici>/aud/_lab/mac-hareketi/hareket.ts


## 3. Saha sürenin yarısında tamamen donuk

Tür: sunum, önem: 3

Kanıt: 6 canlı maçta 22 oyuncu ve topun hepsinin aynı anda durduğu süre %52,8 (maç başına %51-59). En uzun donma 3,1-7,1 sn. Top sürenin %55,4'ünde kıpırdamıyor.
Neden: olay yazısı çıkınca HOLD_MS (900-2800 ms) boyunca hiçbir hedef değişmiyor. Ayrıca olayların %45'inde konum kaydı yok.
Örnekleyici: <geçici>/lab/mh/sample.js ve analyze.js; ham veri aynı klasörde s-*.json

Öneri: Yazı ekrandayken oyun sürsün. Topu elinde tutan takım 5 m'den uzak, ~13 m civarındaki ve yatayda yakın arkadaşına pas yapar (380-1050 ms pas, 260 ms bekleme); kurtarışta top kalecide 520 ms kalır, sonra oyuna girer.
Nefes hareketi: her oyuncuya 0,75 m genlikli, 5,7-7,1 sn periyotlu, oyuncuya özel fazlı sinüs; kalecide 0,4 m.
Bu paslar kayıtlı olay değildir: isim, çizgi ya da yazı üretmez.
Prototipte donma %0, topun durduğu süre %15 (duran top ve kaleci elinde).

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx


## 4. Bireysel atakta golcü orta sahada duruyor, top tek başına gidip gol oluyor

Tür: hata, önem: 3

Kanıt: pitch.tsx:75 `path.find((t) => t.id === id)` yalnız İLK dokunuşu alıyor. Bireysel atakta (origin solo) aynı oyuncu yolda iki kez var: topu aldığı yer ve şut yeri. Nokta ilkinde kalıyor.
38/363 şut (benzetimde 239/2471, hepsi solo); oyuncu şut yerinden ort 36 m uzakta.
Görüntü: <geçici>/lab/shots-mac-hareketi/eski-mid-38-goal-solo.png ve <geçici>/lab/shots-mac-hareketi/eski-mid-7-chance-solo.png

Öneri: Kalıcı çözüm: oyuncunun yoldaki bütün dokunuşları zamanlı liste olsun, top o aralıkta ayağında gitsin (çalım 18 m/sn).
Model gecikirse tek satırlık ara çözüm: `path.findLast(...)`.
Öneri görüntüsü: <geçici>/lab/shots-mac-hareketi/yeni-mid-38-goal-solo.png

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx


## 5. Korner, kart, sakatlık ve değişiklikte top santraya yuvarlanıyor, iki takım orta sahaya dönüyor

Tür: hata, önem: 3

Kanıt: Konumu olmayan olayda pitch.tsx:66 ve :95 topu (50,50)'ye gönderiyor. Maç başına 2,8 korner, 3,4 kart, 7,2 değişiklik, 2 analiz ve 0,2 sakatlık böyle.
"Yeni bir korner. Fenerbahçe baskıyı sürdürüyor." yazarken ceza sahası boş, top orta yuvarlakta: <geçici>/lab/shots-mac-hareketi/eski-mid-12-corner.png
Kart: <geçici>/lab/shots-mac-hareketi/eski-end-4-card.png
Motor bu olaylara yer yazmıyor: match.ts:661 (corner), 762 (card), 805 (injury).

Öneri: Sahada: konumsuz olayda top son yerinde kalır, asla (50,50)'ye gitmez.
- Korner: top topa yakın bayrağa, 6 hücumcu ve 9-10 savunmacı ceza sahasına, orta 640 ms, savunma uzaklaştırır.
- Kart ve sakatlık: top durur, oyuncu topun yanına yürür.
- Değişiklik: giren oyuncu orta çizgide kenardan koşar; atılan 400 ms'de solar.
Motorda (şema değişmez, JSON'daki path/end alanları): corner() bayrak ve ortanın düştüğü yer, card ve injury oyuncunun yeri ± 10 m ile path yazsın. Eski kayıtlar üstteki kuralla açılır.
Öneri görüntüsü: <geçici>/lab/shots-mac-hareketi/yeni-mid-12-corner.png

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/lib/engine/match.ts


## 6. Golden sonra başlama vuruşu yok

Tür: eksik, önem: 3

Kanıt: Santra dizilişi yalnız start, half ve end olaylarında kuruluyor (pitch.tsx `kickoff`). 120 maçtaki golden sonraki 414 atağın hiçbirinden önce santra çizilmiyor; 121'inde (%29) golü atan takım hemen yeniden saldırıyor.
Gol örtüsü kalkınca 22 oyuncu bir anda başka bir atağın ortasında: <geçici>/lab/shots-mac-hareketi/eski-end-35-save-open.png
Ayrıca örtü, top ağa değer değmez açılıyor (match.module.css:151, gecikme 0); topun ağdaki anı görülmüyor.

Öneri: - `.goal` animasyonuna ~400 ms gecikme ver: top ağda görünsün, golcü koşsun.
- Örtü sahayı kapatınca (~600 ms) altta santra dizilişini kur: golü yiyen takım başlar, herkes kendi yarısında, rakip topa en az 9,8 m.
- Sıradaki atağın başına 750 ms ekle: santra pası görünür, sonra atağa kesilir.
Öneri görüntüsü: <geçici>/lab/shots-mac-hareketi/yeni-end-35-save-open.png

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/match.module.css, /home/user/elevenforge/app/(app)/match/replay.tsx


## 7. Penaltı, serbest vuruş ve korner dizilişleri yanlış

Tür: hata, önem: 3

Kanıt: Penaltı: kaleci atanın ARKASINDA, kale boş, oyuncular ceza sahasında geziyor: <geçici>/lab/shots-mac-hareketi/eski-end-34-goal-penalty.png
Serbest vuruş: 99 vuruşun %97'si ceza sahasının içinden (match.ts:534-537 açık oyun formülünü kullanıyor), baraj yok: <geçici>/lab/shots-mac-hareketi/eski-mid-36-save-freekick.png
Korner şutunda ceza sahasında ort 2,1 hücumcu, 2,0 savunmacı var; savunma ceza çizgisinde bekliyor: <geçici>/lab/shots-mac-hareketi/eski-mid-40-goal-corner.png

Öneri: Duran topta kesmeyle sabit diziliş kur, hazırlık 1250 ms:
- Penaltı: kaleci çizgide, atan hariç herkes ceza sahası ve yayın dışında, atan 3 m'den koşar.
- Serbest vuruş: 9,15 m'de baraj (24 m'den yakında 4, 30 m'ye kadar 3, sonra 2 kişi), kaleci barajın kapatmadığı tarafta, 4 hücumcu savunma hattında.
- Korner: ceza sahasında 6 hücumcu, 9 savunmacı, biri yakın direkte.
Motor: serbest vuruş 19-29 m'den ve kaleye en az 17 m'den atılsın (x en çok 82).
Hazır tablo: hareket.ts `setpiece` (satır 272). Öneri görüntüleri: <geçici>/lab/shots-mac-hareketi/yeni-end-34-goal-penalty.png, <geçici>/lab/shots-mac-hareketi/yeni-mid-11-save-corner.png

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/lib/engine/match.ts, <geçici>/aud/_lab/mac-hareketi/hareket.ts


## 8. 8 yeşil formalı kulüp çimde kayboluyor

Tür: sunum, önem: 3

Kanıt: Çim #2f7d4a, form #16a34a: kontrast 1,53. Kulüpler: Çaykur Rizespor, Konyaspor, Kocaelispor, Amed SK, Bursaspor, Bodrum FK, Iğdır FK, Muğlaspor. Amed SK ve Iğdır FK'nin kenar rengi de çimle 1,05 kontrastta.
Aynı kümedeki 612 eşleşmenin 254'ünde (%41) bir takım çime karışıyor. pitch.tsx:122 yalnız iki formayı birbiriyle karşılaştırıyor, çimle değil.
Görüntü: <geçici>/lab/shots-mac-hareketi/canli-amed-1440.png

Öneri: Tek değer yeter: pitch.module.css:1'de çimi #2c5f43 yap. 36 kulübün en yakın gövde rengi bile çimden net ayrılıyor (Lab farkı en az 42; bugün 27), beyaz topun kontrastı 5,1'den 7,4'e çıkıyor, koyu temada daha sakin.
Ek kural: kenar renginin çime kontrastı 1,8'in altındaysa kenar beyaz olsun (Amed SK, Iğdır FK).
Karşılaştırma: <geçici>/lab/shots-mac-hareketi/cim-karsilastirma-amed.png
Deneme betiği: <geçici>/aud/_lab/mac-hareketi/renk2.ts

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.module.css, /home/user/elevenforge/app/(app)/match/pitch.tsx


## 9. Taktik ayarları sahaya hiç yansımıyor

Tür: eksik, önem: 3

Kanıt: Savunma hattı, genişlik, pres ve tempo ne olursa olsun takım boyu 45 m (p10 44,8, p90 46,5), genişlik 36,6 m (p10 = p90). pitch.tsx taktik okumuyor; match-day.ts:154-167 lineupsJson'a yalnız dizilişi yazıyor, ayarlar maçla saklanmıyor.
Menajer taktiğini değiştiriyor, sahada hiçbir fark görmüyor.

Öneri: match-day.ts lineupsJson'a `homeTactics` ve `awayTactics` eklesin: {mentality, pressing, tempo, defLine, width}. Şema değişmez; eski maçta alan yoksa hepsi 2 sayılır. lib/queries/match.ts isteğe bağlı okur.
Formüller (metre):
- Hat, hücum: clamp(4+0.60bu+2.5(DL-2)+1.5(M-2), 13, 54+2(DL-2)); savunma: clamp(4+0.56bu+2.5(DL-2), 7.5, 45+3(DL-2))
- Yarı genişlik, hücum: 25+3(G-2), kanatlarda x1,18; savunma: 18+0.8(G-2)
- Pres: basma bölgesi 42+14P m, durma mesafesi 4-0.6P m, ikinci adam 9.4-1.2P m
- Tempo: pas süresi x(1-0.07(T-2))
Prototipte 0'dan 4'e fark: savunma hattı 25,3 → 35,9 m, hücum genişliği 33,7 → 49,1 m, ikinci presçinin topa uzaklığı 11,6 → 9,6 m. Pres farkı en zayıf olanı.

Dosyalar: /home/user/elevenforge/lib/jobs/match-day.ts, /home/user/elevenforge/lib/queries/match.ts, /home/user/elevenforge/app/(app)/match/pitch.tsx


## 10. Hazır konum modeli: prototip, formüller ve bağlama adımları

Tür: eksik, önem: 3

Kanıt: Prototip <geçici>/aud/_lab/mac-hareketi/hareket.ts: 431 satır, bağımlılık yok, React'sız saf hesap, rastgelelik yok, strict tsc ve eslint temiz. Kayıtlı pas ve şut noktaları birebir korunuyor.
Maliyet bugünkü sayfayla aynı, iki sürüm de 60 kare/sn: ana iş parçacığı masaüstü 1x'te 41,4 ms/sn (bugün 41,9), telefon boyu 4x yavaşlatmada 227 ms/sn (bugün 200). Kare başına hesap 0,22 ms, 4x'te 1,2 ms.
Tarayıcıda izle: <geçici>/lab/mh/demo-mid-a.html aç, konsolda play().
Bilinen kusurlar: pasların %4-8'i hâlâ ofsayt görünüyor; 12 maçta 6 dokunuşta oyuncu 3 m'den fazla geç kaldı; 1x maç süresi 88 sn'den 113 sn'ye çıkıyor.

Öneri: 1) Dosyayı app/(app)/match/motion.ts yap. Geçici klasörde duruyor, silinmeden taşı.
2) replay.tsx: setTimeout yerine tek requestAnimationFrame saati; oynarken kalan süreden dt*hız düş. moveMs yerine flight(events, i, tempo).total, beklemeler 900/1000/1500/2800.
3) pitch.tsx: Motion'ı ref'te tut. Sıra değişince scene(events, i), yazı gelince ids(...) ve landed(events, i), her kare step(dt*hız) çağır; 22 nokta ve topa yalnız transform ve opacity yaz. CSS geçişi, WAAPI ve iz çizgisi kalkar.
4) React yalnız isim, renk ve öne çıkan oyuncu değişince çizer.
5) Art arda gelen değişiklikleri tek beklemede göster (maç başına ~3 sn kazandırır).
Döngü örneği: aynı klasörde demo.ts. Kabul ölçütü olc.ts: donma %0, kaleci en çok 3 m, oyuncu p99 en çok 22 m/sn, top en çok 52 m/sn.

Dosyalar: <geçici>/aud/_lab/mac-hareketi/hareket.ts, <geçici>/aud/_lab/mac-hareketi/demo.ts, <geçici>/aud/_lab/mac-hareketi/olc.ts, /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx


## 11. Ofsaytta bekleyen forvetler, baskıya çıkmayan savunma

Tür: sunum, önem: 2

Kanıt: 17 maçta pasların %59'unda (243/411) alıcı savunmanın gerisinde, ort 6,3 m ofsaytta. Şut anında en yakın savunmacı ort 7,5 m uzakta, 2 m içinde olan yalnız %1. Ceza sahasında ort 1,8 hücumcuya 1,2 savunmacı. Olay başına 0,94 çift nokta üst üste.
Savunma hattı topla kayıyor (18 → 49 m) ama kimse topa çıkmıyor, kimse adam tutmuyor.

Öneri: - Ofsayt: hücumcu, topun gerisinde değilse sondan ikinci savunmacının en az 0,8 m gerisinde kalır; pasla birlikte arkaya koşar.
- Pres: topa en yakın savunmacı bölge içindeyse kale tarafından basar; değişmesi için diğeri 2 m daha yakın olmalı (titremesin).
- Adam tutma: top kaleye 42 m'den yakınsa her rakibe en yakın boş savunmacı, 2,8 m kale tarafında; ceza sahasında ağırlık 0,85, dışında 0,5.
- Koşular: top kaleye 45 m'den ilerideyse top tarafındaki bek +7 m bindirir; top ceza sahası yanındayken ters kanat arka direğe girer.
- 2,7 m'den yakın iki nokta birbirini iter.
Prototipte (18 maç): ofsayt görünen pas %3,7, şutta en yakın savunmacı 3,6 m, ceza sahasında 2,1'e 4,8, üst üste 0,58 çift.

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, <geçici>/aud/_lab/mac-hareketi/hareket.ts


## 12. Motor ceza sahası dışından şut üretmiyor, anlatım bununla çelişiyor

Tür: denge, önem: 2

Kanıt: 120 maçta 2471 şut: ort mesafe 10,7 m, ceza sahası dışından yalnız %0,2. (Gerçekte ort ~16-17 m, %35-40 dışarıdan; genel bilgi.) Neden: match.ts:534 `near` en az 74.
Anlatımda "ceza sahası dışından" geçen 168 şutun 168'i de içeriden çiziliyor (commentary.ts:133 ve :179). Biri korner sonrası şut.

Öneri: match.ts shoot():
- open, solo ve long için kalite çarpanı ikiye ayrılsın: %42 olasılıkla 0.22+rng*0.3 (uzak), yoksa 0.92+rng*1.07. Ortalama 1,0 kalır.
- Mesafe d = clamp(4.6*(0.4/xg)^0.74*(0.9+rng*0.2), 4, 30) m; ortada en çok 14 m.
- Açı a = (rng+rng-1)*(d<16 ? 1.01 : 0.73) radyan; x = 100-d*cos(a)/1.05, y = 50+d*sin(a)/0.68
Dağılım benzetimi: open şutların %39'u dışarıdan, ort xG 0,128'de aynı. Motorda denenmedi: gol ortalaması ve anlatılan ıska sayısı (big eşiği 0,2) yeniden ölçülmeli.
Anlatım: "dışından" cümleleri yalnız şut gerçekten dışarıdansa seçilsin; konum, commentary fonksiyonlarına parametre olarak geçsin.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/engine/commentary.ts


## 13. Duraklat topu durdurmuyor, Devam Et ekranı bekletiyor

Tür: hata, önem: 2

Kanıt: Canlı 3 deneme: Duraklat'a basıldıktan sonra top 1,2-1,7 sn daha yürüdü, 36, 42 ve 62 m yol aldı. Devam Et'ten sonra yazı 1375-1872 ms sonra geldi; ikisinde top bu sürede hiç kıpırdamadı.
Neden: replay.tsx:56 zamanlayıcısı her devamda baştan kuruluyor; pitch.tsx:127 `data-paused` için CSS kuralı yok, WAAPI ve geçişler durmuyor.
Yeniden üretim: sunucu 3102'de açıkken lab klasöründe `node mh/durak.js 3102 shots-mac-hareketi/auth-a.json`

Öneri: Tek requestAnimationFrame saati (konum modeli bulgusunun 2. adımı) ikisini birden çözer: dururken kalan süre azalmaz, sahne donar, devamda aynı kareden sürer. Hız değişince de sıçrama olmaz. Sekme arkadayken oynatma kendiliğinden durur, gol kaçmaz.
Model gelmeden ara çözüm: duraklatınca `el.getAnimations({subtree:true})` listesini pause/play et ve zamanlayıcıda kalan süreyi sakla.

Dosyalar: /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/pitch.tsx


## 14. Pas verenler kendi mevkisinde değil, ortası olmayan ortalar var

Tür: denge, önem: 2

Kanıt: Kanat, bek ve iç oyuncu dokunuşlarının %28'i kendi yerinin ters kanadında (107/389). Dokunuş ile oyuncunun şeridi arası ort 14,3 m, p90 28,6 m.
Atağı başlatan, uzaklığa bakılmadan seçiliyor (match.ts:546).
%12 olasılıkla pas veren yazılmıyor (match.ts:509): 35/341 korner, 53/489 orta ve 28/254 uzun top atağında yalnız şut çiziliyor. Anlatım uzun topu anlatırken sahada uzun top yok: <geçici>/lab/shots-mac-hareketi/eski-end-14-goal-long.png

Öneri: match.ts shoot():
- Dokunuşun yanal yeri = 0.65*oyuncunun slot şeridi + 0.35*rastgele.
- Başlatan ve pas veren ağırlığını exp(-uzaklık/14 m) ile çarp.
- Korner, orta ve uzun topta pas veren her zaman yazılsın; yazılmama payı yalnız open ve counter'da kalsın. Asist sayısı değişmesin isteniyorsa path'e yaz, asist hanesine yazma.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts


## 15. Masaüstünde saha basık, çizgiler eksik, köşeler kırpılıyor

Tür: sunum, önem: 2

Kanıt: pitch.module.css:1 oranı 105/54: 1440 px'te 780x401. Dikey mesafeler %21 kısa, orta yuvarlak elips (telefonda 105/70, doğru).
Ceza sahası 15x37 m çizili (gerçeği 16,5x40,3). Ceza noktası, ceza yayı, santra noktası ve kale yok. Kale çizgisi 1,5 birim içeride; x=100'e giden top ve korner bayrağındaki oyuncu yarı kırpılıyor.
Görüntü: <geçici>/lab/shots-mac-hareketi/canli-1440-dark.png

Öneri: viewBox="-2 -2 109 72": saha 0-105 x 0-68 gerçek ölçüde, çevrede 2 m pay. Konum yüzdesi (x*1.05+2)/109 ve (y*0.68+2)/72 olur; prototipteki G sabiti 0 yapılır.
Çizgiler: orta yuvarlak r 9,15; `M0 13.85h16.5v40.3H0`; `M0 24.85h5.5v18.3H0`; nokta (11,34); yay `M16.5 26.69a9.15 9.15 0 0 1 0 14.62`; kale `M0 30.34h-1.6v7.32H0`; sağ taraf aynası.
Boy: aspect-ratio 109/72, max-width max(640px, calc((100svh - 480px)*1.51)), ortalı. Hesaba göre 900 px yükseklikte düğmeler ekranda kalır; tarayıcıda denenmedi.

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.module.css, /home/user/elevenforge/app/(app)/match/pitch.tsx


## 16. Bir golü yeniden izlemenin yolu yok

Tür: eksik, önem: 2

Kanıt: Saha yalnız canlı oynatımda çiziliyor (match-ui.tsx, `started && !done`). Maç bitince tek seçenek "Baştan İzle", yani 60-107 sn. Önemli Anlar'daki gol satırları tıklanamıyor. Football Manager'da goller tek tek yeniden izlenebiliyor (genel bilgi).

Öneri: Önemli Anlar'da gol, iptal gol ve penaltı satırı düğme olsun (en az 48 px, aria-label "53. dakika golünü izle"). Dokununca tabelanın altındaki saha alanı açılır, yalnız o atak oynar, bitince kapanır. Yeni kart ya da ekran yok.
Konum modeliyle iki çağrı yeter: scene(events, i), landed(events, i). Yeri kayıtlı olmayan eski maçta satır düz yazı kalır.

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx
