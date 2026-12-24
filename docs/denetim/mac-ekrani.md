# mac-ekrani denetimi, 6/10

Temel sağlam: sonuç kullanıcı istemeden görünmüyor, saha motorun kaydettiği pas ve şutu oynatıyor, arayüz sakin, iki tema da okunuyor. Puanı düşürenler ölçüldü: dizüstünde ve yatay telefonda sahne ekrana sığmıyor, gol cümlesi gözle 40 ms görünüyor, kaleci hiçbir şutta kalesinde değil, sonuç her dönüşte yeniden gizleniyor, kupa maçı hiç izlenemiyor. Football Manager ya da SofaScore bilen biri tekrar, şut haritası, geçmiş maç ve maçın açıklamasını hemen arar.
10 için kalan en önemli üç şey:
1) İnandırıcı an: kaleci kalede, top korner bayrağında, gol ve penaltı okunacak sürede, bütün sahne tek ekranda.
2) Her maç kendi adresinde: kupa dahil, kaldığı yerden, gole ya da şuta dokununca tekrar oynar, ana sayfadan tek düğmeyle açılır.
3) Bitişte iki düz cümleyle neden kazandın ya da kaybettin, sıradaki maçta kim yok.

## Ölçümler

594 maç: olay ortalaması 41,7; 1x süre 68 / 86 / 109 sn (p10 / p50 / p90). Penaltı 0,23, kırmızı kart 0,18, iptal gol 0,09, sakatlık 0,10 (maç başına). Aynı dakikada gelen ardışık olay %24.
Sığma (düğmelerin alt kenarı / sınır): 1366x768 885/768, 1280x720 885/720, 390x664 alt çubuk 599, 360x640 663/575; önerilen kurallarla 742/768, 694/720, 583/599, 563/575, 896x414'te 338/414.
Gol: katman 4.101 ms sayfada, cümle 40 ms görünür. Yenileme: 30 saniyede 35.827 bayt.
Kontrast: metinler koyu temada en az 6,46, açık temada en az 5,88. Çimle benzer yeşil forma 9 kulüpte (kontrast 1,53), kenar çizgisi ayırıyor.
Kare aralığı: 390 px'te 4 kat yavaş işlemcide p95 50 ms, 16 saniyede 55 kare 34 ms üstü; makine yükü 11,9 iken ölçüldü, gerçekte daha iyi olabilir.
Gol yolları: 1.897 golün 476'sı paslı oyun, 315 kontra, 304 orta, 235 korner, 217 uzaktan, 172 bireysel, 115 penaltı, 63 serbest vuruş.
Karşılaştırma kaynakları: Football Manager 26 maç günü (olaylar arası Maç Özeti ekranı, gerilime göre artan önemli anlar, gol türüne göre tekrar) https://www.footballmanager.com/fm26/features/where-storytelling-evolves-fm26s-match-day-experience ; SofaScore baskı grafiği https://www.sofascore.com/news/how-sofascores-attack-momentum-changed-sport-analysis ; Flashscore dakika dakika baskı https://www.flashscore.co.uk/news/momentum/YgzwGjeU/

## Dokunulmasın

Sonucun kullanıcı seçene kadar gizli kalması ve maçın kendiliğinden başlamaması. Her durumda tek dolu düğme (Maçı İzle, bitince Sıradaki Maça Hazırlan). Önce topun yürümesi, sonra cümlenin gelmesi: golü yazı değil saha söylüyor. Yalnız transform ile hareket (1440'ta karelerin %95'i 16,8 ms altında). Nabız çizgisinin dili: ev sahibi yukarı, deplasman aşağı, boy olayın ağırlığı. Önemli Anlar'da dakikanın ortada durması ve değişikliklerin burada gösterilmemesi. İstatistikte beklenen golün en üstte, önde olanın koyu yazılması. Kulüp renginin sahayı geçmesi fikri (yalnız alanı ve süresi değişsin). Forma çakışma kuralı: 612 eşleşmenin hiçbirinde iki takım benzer renkte kalmadı. Eski kayıtların bozulmadan açılması: önceki motorun biçimi 1440 ve 390'da hatasız açıldı, yeri kayıtlı değilse saha uydurulmuyor. Adların kadro kaydından gelmesi. İlk maç öncesi ekran sakin ve yeterli.

## Denenmeyenler

Safari ve Firefox (yalnız Chromium vardı), gerçek telefon, gerçek ekran okuyucu ve cihaza bildirim. Arka plan sekmesi yalnız olay taklidiyle denendi; gerçek tarayıcıda zamanlayıcılar kısılır, davranış biraz farklı olabilir. Uzatma ve penaltı atışları ekranda izlenemedi, çünkü kaydı üretilmiyor; motor kodundan okundu. Kopyalarda gerçekten eski bir kayıt yoktu; önceki motorun biçimine çevrilmiş tek maçla denendi. Canlı siteye istek atılmadı. Kupa satırının fixtures tablosuna yazılması denenmedi, yalnız okuyan sorgular tarandı. Saha formülü sayıyla doğrulandı, ekranda çizilmedi. FotMob ve OneFootball ekran düzeni aramada doğrulanamadı. Boş kayıt denemesinin ilkinde 3202 portu başka bir denetçinin sunucusuna denk geldi; yalnız /match sayfası okundu, ölçüm 3911'de yinelendi.


## 1. Canlı maç dizüstünde, çubuklu iPhone'da ve yatay telefonda ekrana sığmıyor

Tür: hata, önem: 3

Kanıt: sizes.js ölçümü. 1366x768, 1280x720 ve 1024x768'de saha 305-706 px, altyazı 774-821, düğmeler 835-885: altyazı ve Duraklat ekran dışında. 390x664 (Safari çubukları açık iPhone) ve 360x640'ta düğmeler, 599 ve 575'te başlayan alt çubuğun altında. 896x414'te saha 297'de, alt çubuk 349'da başlıyor: sahanın yalnız 52 px'i görünüyor (844x390'da 28 px). Telefonda altyazı dört satıra çıkınca düğmeler 22 px kayıyor (656'dan 678'e). Görüntüler: <geçici>/lab/shots-mac-ekrani/sz-1280x720-light-1live.png ve sz-896x414-dark-1live.png.

Öneri: match.module.css: .stage { scroll-margin-top: 72px } (mobilde 60), .live { width: min(780px, 100%, calc((100dvh - 400px) * 105 / 54)) }. Maçı İzle'ye basınca sahne scrollIntoView({ block: 'start' }). @media (orientation: landscape) and (max-height: 500px): saha solda, yükseklik calc(100dvh - 24px), genişlik bunun 105/70'i; skor, altyazı ve düğmeler sağ sütunda; oynarken alt çubuk ve üst başlık gizli. Bu kuralları tarayıcıya ekleyip sekiz boyutta denedim, hepsi sığdı (fit.js; oneri-1280x720.png, oneri-896x414.png aynı klasörde). Altyazı alanı üç satıra sabitlensin.

Dosyalar: /home/user/elevenforge/app/(app)/match/match.module.css, /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/pitch.module.css, /home/user/elevenforge/components/layout/shell.module.css


## 2. Saha resmi inandırmıyor: kaleci kalede değil, korner orta sahada

Tür: hata, önem: 3

Kanıt: pitch.tsx:79-84 yerleşim formülü, pitchgeo.ts hesabı: şut x=92'den çekilirken savunan kaleci kaleye 16,3 m uzakta, stoperlerle aynı hizada; top ortadayken 19,8 m. Şut çeken oyuncu çoğu karede kalecinin arkasında, kale boş (olayli-bas.png). 86. dakikadaki penaltıda kaleci topu kullananın arkasında duruyor, yazı 'doğru köşeyi buldu ve kurtardı' diyor (olayli-son.png, alt sıra). Top x=80'deyken santrfor 85'te, stoperler 80,5'te: savunmanın arkasında. Korner olayında konum olmadığı için top korner bayrağına değil orta noktaya gidiyor (594 maçta 1.704 korner). 4-3-3'e karşı 4-3-3'te (88 maç) iki çift orta saha boş anda birebir üst üste (w1440-048.png). Kale çizilmiyor. Görüntüler: <geçici>/lab/shots-mac-ekrani/.

Öneri: pitch.tsx: bx topun o takımın kalesine uzaklığı olsun. Kaleci: kendi kalesinden clamp(3 + bx * 0.09, 3, 11), y = 50 + (at.y - 50) * 0.12. Saha oyuncusu: bx < 40 iken push = 0.36 + (40 - bx) * 0.006, yoksa 0.36. Topa dokunmayan hücumcu, topu ve son savunmacıyı geçemesin. Denedim (geo2.ts): top 92'deyken kaleci 3,9 m, stoper 92,9, santrfor 89,7. Penaltıda kaleci çizgide (x=1,5), kalan yirmi oyuncu ceza sahası dışında. Korner olayında top hücum yönündeki köşeye (x 0 ya da 100, y 0 ya da 100). İki nokta 2 birimden yakınsa deplasman 2,5 birim kaysın. Saha çizimine 1,5 m derinlikte iki kale kutusu eklensin.

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/pitch.module.css


## 3. Gol anında gol cümlesi, yeni skor ve saha görünmüyor

Tür: hata, önem: 3

Kanıt: Gol katmanı bütün sahneyi kaplıyor (match.module.css:93, inset: 0). goalframes.js, 1440x900, 1x: gol cümlesi sayfada 2.732 ms duruyor ama gözle yalnız 40 ms görünüyor; katman kalkınca altyazı çoktan sıradaki ataktan geliyor. Skor rakamının düşüşü ve topun ağa gidişi katmanın altında kalıyor, katmanda yeni skor yazmıyor, Duraklat da örtülüyor. Görüntüler: <geçici>/lab/shots-mac-ekrani/goal-sheet.png ve ph390-sheet1.png (son kare).

Öneri: match-ui.tsx: GoalMoment yalnız saha kutusunun içine çizilsin; tabela, altyazı ve düğmeler açıkta kalsın. Top ağda 500 ms beklesin (animation-delay: 500ms), katman 2.200 ms kalsın, altındaki satıra skor eklensin: 'Fred, 28. dakika, 1-0'. replay.tsx: golde bekleme 2.800 yerine Math.max(2800, 600 + 30 * e.text.length) / speed (ortanca gol cümlesi yaklaşık 137 harf, yani 4,7 sn).

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/match.module.css, /home/user/elevenforge/app/(app)/match/replay.tsx


## 4. İzlenen maçın sonucu ve kaldığı yer saklanmıyor

Tür: hata, önem: 3

Kanıt: behav2.js: 18. dakikada Kadro'ya geçip dönünce maç baştaki gizli ekrana sıfırlanıyor. Sonucu gördükten sonra başka sayfaya gidip dönünce ya da yenileyince 'sonucu izlemeden görmeyeceksin' yeniden çıkıyor (<geçici>/lab/shots-mac-ekrani/back-after-result.png). 4x hız yenilemede 1x'e dönüyor. Neden: replay.tsx:32-46'da count, begun ve speed yalnız useState.

Öneri: replay.tsx: localStorage'da ef.match.<fixtureId> = { n, seen } ve ef.match.speed. seen ise sayfa bitmiş hâlde açılsın. Yarım kalan maçta tek dolu düğme 'Kaldığın Yerden Devam Et', yanında sessiz 'Baştan İzle'. Okuma useSyncExternalStore ile, sunucuda boş değer; ilk çizimde titreme olmaz. Depolama yoksa bugünkü davranış sürsün.

Dosyalar: /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/match-ui.tsx


## 5. 30 saniyelik yenileme oynatmayı bozuyor, yeni tur izlenen maçı siliyor

Tür: hata, önem: 3

Kanıt: refresh2.js: her 30 saniyede 35.827 bayt geliyor; olay dizisinin kimliği değişince bekleme baştan başlıyor (63. dakikadaki atak yaklaşık 1.860 yerine 2.776 ms) ve top (0,5; 3,2)'den (0; 34,9)'a sıçrayıp atağı yeniden oynuyor. multi.js: rakip menajer 4. hafta maçını 12. dakikada izlerken kurucu 5. haftayı oynattı; 23,7 saniye sonra ekran gizli 5. hafta maçıyla değişti ve 4. hafta maçı bir daha açılamadı. Görüntü: <geçici>/lab/shots-mac-ekrani/multi-rakip-sonra.png.

Öneri: match-ui.tsx: MatchReport içinde maç useState(props.match) ile sabitlensin (key fixtureId kalsın); zamanlayıcı ve top yenilemeden etkilenmez. MatchUi, oynatma sürerken gelen yeni maçı ekrana basmasın; sahnenin altında tek satır göstersin: '5. hafta maçın oynandı', yanında 'Aç'. page.tsx: LiveRefresh oynarken bağlı olmasın.

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/page.tsx, /home/user/elevenforge/components/dashboard-auto-refresh.tsx


## 6. Yalnız son maç açılıyor ve ana sayfa maçın oynandığını söylemiyor

Tür: eksik, önem: 3

Kanıt: /match parametre almıyor, loadLatestMatch tek kayıt çekiyor. Hafta oynandıktan sonra ana sayfanın gövdesinde /match bağlantısı sıfır; bildirim yalnız 'Hafta 5 oynandı' diyor (play-round-button.tsx:25, <geçici>/lab/shots-mac-ekrani/dash-after.png). Kulüp sayfasındaki eski sonuçlar rakip kulübe gidiyor (club/[id]/page.tsx:88), gazetedeki 'Senin Maçın' (newspaper-ui.tsx:84) tıklanmıyor. Sezonun 594 maçının anlatımı kayıtlı ama son maç dışındakilere ve arkadaşının maçına ulaşılamıyor. Ek kusur: son kaydın anlatımı boşsa 19. haftada 'İlk Maç' yazıyor (st-nulljson-1440.png).

Öneri: Yeni yol app/(app)/match/[id]/page.tsx ve lib/queries/match.ts içinde loadMatch(ctx, id); koşul fixtures.leagueId = ctx.league.id. /match son kendi maçını açmayı sürdürsün. Ana sayfada izlenmemiş maç varken tek dolu düğme 'Maçını İzle' olsun, skor yazmadan; izlenince 'Taktiği Hazırla' geri gelsin. Kulüp sayfası sonuç satırları ve gazete /match/<id>'ye bağlansın. Anlatımı boş kayıt atlanıp bir önceki açılsın (isNotNull(fixtures.commentaryJson)).

Dosyalar: /home/user/elevenforge/app/(app)/match/page.tsx, /home/user/elevenforge/lib/queries/match.ts, /home/user/elevenforge/app/(app)/dashboard/next-match.tsx, /home/user/elevenforge/app/(app)/dashboard/play-round-button.tsx, /home/user/elevenforge/app/(app)/club/[id]/page.tsx, /home/user/elevenforge/app/(app)/newspaper/newspaper-ui.tsx


## 7. Kupa maçı, uzatma ve penaltılar hiç izlenemiyor

Tür: eksik, önem: 3

Kanıt: Kopyada 4. sezon 3. hafta günü Fenerbahçe 6-2 Bodrum FK kupa maçı oynandı: /match aynı günün lig maçını gösterdi, ana sayfada tek söz yok, skor yalnız /cup'ta (<geçici>/lab/shots-mac-ekrani/cupday-1440-mac.png, cupday-1440-ana.png, cupday-1440-kupa.png). cup.ts:193 yalnız skor ve kazananı yazıyor; olaylar, istatistik, kadro ve penaltı skoru atılıyor. 3. sezonda iki tur penaltıya gitti; bilgi yalnız akış metninde. match.ts:896 penalties() olay üretmiyor, 91. dakikada uzatma olayı yok.

Öneri: Göçsüz yol: kupa maçı oynanınca fixtures tablosuna division: 0, status 'finished', o haftanın numarasıyla satır yazılsın; statsJson'a cupRound ve shootout { home, away } eklensin. ne(fixtures.division, 0) süzgeci gereken yerler: lib/jobs/season.ts:139 (ikili averaj), lib/jobs/newspaper.ts:49, lib/queries/club-detail.ts:177. Pano, menajer profili ve gazete bölümleri zaten lige göre süzüyor. match.ts: 90, 105 ve 120'de ara olayı, her penaltı atışı ayrı olay. Nabız çizgisi uzatmayı baştan ele vermesin: length, saat 90'ı geçene kadar 90 kalsın.

Dosyalar: /home/user/elevenforge/lib/jobs/cup.ts, /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/jobs/newspaper.ts, /home/user/elevenforge/lib/queries/club-detail.ts, /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/cup/page.tsx


## 8. Bir gole ya da ana dönülemiyor, şut haritası yok

Tür: eksik, önem: 3

Kanıt: useReplay yalnız start, toggle, faster, next ve finish veriyor (replay.tsx:81-104); geri gitme yok. Nabız çizgisi role=img ve tıklanmıyor (replay.tsx:150), Önemli Anlar satırları düğme değil. Bir golü yeniden görmek için ortanca 86 saniyelik maçı baştan izlemek gerekiyor. Maç başına yaklaşık 20 şutun yeri, sonucu ve gol olasılığı kayıtlı, hiçbir ekranda gösterilmiyor. SofaScore canlı şut haritası, Football Manager gol tekrarı sunuyor.

Öneri: replay.tsx: seek(i) (setCount(i + 1), setLanded(false), setRunning(true)) ve tek an oynayıp sonuca dönen kip. Önemli Anlar'da gol ve kaçan penaltı satırı en az 48 px yüksekliğinde düğme: dokununca o an sahada oynar, sonra sonuç ekranı geri gelir. Nabız çizgisi (zaten 44 px) dokunulan dakikaya gitsin. Bitişte 'Baştan İzle' yanında sessiz 'Golleri İzle'. İstatistik sekmesinin başına aynı sahada şut haritası: çap 6 + 14 * sqrt(xG) px, gol dolu, kaçan boş; dokununca o an oynar.

Dosyalar: /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/pitch.tsx


## 9. Neden kazandın, neden kaybettin ve bedeli ne: söylenmiyor

Tür: eksik, önem: 3

Kanıt: Bitiş ekranının tek cümlesi 'Maçın Oyuncusu X, 8,4' (<geçici>/lab/shots-mac-ekrani/w1440-end-full.png). Oysa 594 maçın 88'inde (%15) beklenen golü en az 0,3 düşük olan kazandı, 39'unda fark 0,8 ve üstü; 100 maçta kırmızı kart var. Kayıtlı veriden kural taslağı yazıp 594 maçın iki tarafı için koştum (neden.ts): %65'inde en az bir, %26'sında iki ve üstü cümle çıkıyor. Örnek: 'Rakip 6. dakikada on kişi kaldı; sonrasını 2-0 oynadın.'

Öneri: Yeni saf işlev lib/match-reasons.ts, öncelik sırası: kırmızı kart öncesi ve sonrası skor; beklenen gol ile sonucun ters düşmesi (fark 0,5 ve üstü) ve kaleci kurtarışı; aynı yoldan yenen iki ve üstü gol; 80'den sonra gelen belirleyici gol; en zayıf oyuncu (5,3 ve altı). En çok iki düz cümle, Maçın Oyuncusu satırının üstünde; kural çıkmazsa 'Dengeli maçtı: beklenen gol 1,4-1,2.' Altına tek satır 'Sıradaki maçta yok: Ülvan (kırmızı kart)'. Yeni maçlar için match-day.ts lineupsJson'a homeTactics ve awayTactics yazsın (göç yok); sonra taktik nedeni de söylenebilir.

Dosyalar: /home/user/elevenforge/lib/match-reasons.ts, /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/lib/jobs/match-day.ts, /home/user/elevenforge/lib/queries/match.ts


## 10. Altyazı okunamayacak kadar hızlı geçiyor

Tür: sunum, önem: 2

Kanıt: read.ts, 594 maç, 1x: gol dışı cümlelerin %99'u saniyede 20, %70'i 40 harften hızlı; ortanca 45. Altyazı ölçütü 17-20'dir (genel bilgi). Başlama cümlesi yaklaşık 150 harf, 1,25 saniye. Devre arası da 1,25 saniye. Sekiz değişiklik 59-77. dakikalar arasında tek tek 1,25'er saniye geçiyor.

Öneri: replay.tsx: hold = Math.max(HOLD_MS[w], 600 + 30 * e.text.length). Ağırlığı 0 olanlar (maç başına 7,7: korner, ikili mücadele, yorum) canlıda atlanıp Anlatım'da kalsın. Aynı takımın iki dakika içindeki değişiklikleri tek cümle olsun. Denedim (hold.ts): ortanca süre 86'dan 108 saniyeye çıkıyor, hız 45'ten 25 harf/saniyeye iniyor; hızlı isteyen için 2x ve 4x duruyor. Canlıdaki başlama cümlesi kısalsın: 'Maç başladı. Hakem Volkan Bayarslan.'

Dosyalar: /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/lib/engine/commentary.ts


## 11. Penaltı, iptal gol, kırmızı kart ve devre arasında gerilim yok

Tür: sunum, önem: 2

Kanıt: Olayların %48'i aynı 'X geliyor…' cümlesiyle başlıyor, maç başına 19,9 kez (match-ui.tsx:129). Eyüpspor 1-1 Gaziantep FK: 86. dakikadaki penaltı 0,9 saniye 'Eyüpspor geliyor…', hemen ardından sonuç; penaltı verildiği söylenmiyor. İptal gol de aynı. 6. dakikadaki kırmızı kart 1,75 saniyelik tek satır. 'Ekmeğini yiyor' ya da 'biçilmiş kaftan' kalıbı maçların %32'sinde en az üç kez; 'yine geçemedi' ilk kurtarışta da yazılıyor (commentary.ts:180). 'Oyun orta sahada düğümlendi' satırının başlığı 'İkili Mücadele'.

Öneri: caption() kaynağa göre kısa cümle yazsın: counter 'X kontraya çıktı…', corner 'X korneri kullanıyor…', freekick 'Serbest vuruşta Y…', long 'Y uzaktan deniyor…', penalty 'Penaltı. Topun başında Y.' Penaltıda moveMs 900 yerine 2.600 ms. İptal golde önce 1.800 ms 'Gol. Hakem pozisyona bakıyor.', sonra karar. Kırmızı kart 2.800 ms beklesin. Devre arasında saat 4 saniye dursun, skor ve şut sayısı görünsün. commentary.ts: kalıp maç içinde ikinci kez seçilmesin; 'yine' yalnız o oyuncunun önceki şutu varsa.

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/lib/engine/commentary.ts


## 12. Duraklat topu durdurmuyor, arka planda maç sürüyor

Tür: hata, önem: 2

Kanıt: behav2.js: Duraklat'tan sonra top yaklaşık 1 saniye daha yürüyüp kaleye varıyor (x 32,7'den 0'a), altyazı 'geliyor…' kalıyor; Devam Et'ten sonra resim 1.396 ms donuk (<geçici>/lab/shots-mac-ekrani/pause-1500.png). misc.js: sekme gizlendi olayı taklit edilince 12 saniyede dakika 8'den 27'ye ilerledi. Maç klasöründe visibilitychange ve wakeLock yok. Dokunmadan geçen 86 saniyede telefon ekranı kilitlenebilir (tahmin).

Öneri: pitch.tsx: run ve drawn animasyonları ref'te tutulsun; playing false olunca pause(), true olunca play(). replay.tsx: olayın başlangıç zamanı ref'te dursun, devamda yalnız kalan süre beklensin. document.hidden olunca setRunning(false). Oynarken navigator.wakeLock?.request('screen'), durunca bırakılsın; desteklenmeyen tarayıcıda sessizce geçilsin.

Dosyalar: /home/user/elevenforge/app/(app)/match/pitch.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx


## 13. Klavye, ekran okuyucu ve azaltılmış hareket eksik

Tür: hata, önem: 2

Kanıt: behav2.js: Enter ile Maçı İzle'den sonra odak sayfa gövdesine düşüyor; boşluk tuşu duraklatmıyor, sayfayı 517 px kaydırıyor; sağ ok iş yapmıyor. misc.js: azaltılmış harekette ilk ekran doğrudan '3-0 Maç Sonucu', izleme düğmesi hiç yok (<geçici>/lab/shots-mac-ekrani/reduced-390.png). Canlı bölge yalnız golü okuyor; kırmızı kart, penaltı, devre ve bitiş okunmuyor. Sekmelerde aria-controls ve ok tuşu yok. 320 px genişlikte sekmeler 38 px taşıyor. Açık temada sarı kart işaretinin kontrastı 1,92.

Öneri: match-ui.tsx: başlayınca odak Duraklat düğmesine geçsin; sahnede boşluk duraklat, sağ ok sonraki, sol ok önceki olay. Kendi sekme satırı yerine app/(app)/segments.tsx Segments kullanılsın. replay.tsx: azaltılmış harekette sonuç yine gizli kalsın, Maçı İzle aynı saatle yazılı anlatımı akıtsın; saha ve gol katmanı hareketsiz olsun. aria-live'a ağırlığı 2 ve üstü olaylar, devre arası ve maç sonucu eklensin. Sarı işaret açık temada #a16207.

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/match.module.css, /home/user/elevenforge/app/(app)/segments.tsx


## 14. Tabela, Önemli Anlar ve Kadrolar beklenen bilgiyi vermiyor

Tür: eksik, önem: 2

Kanıt: Tabelada golcü ve kırmızı kart yok; on kişi kalan takım yalnız eksik noktadan anlaşılıyor. 62. dakikada kırmızı işaret aynı dakikadaki gol noktasının altında kaldı (olayli-son.png). Önemli Anlar'da asist, o anki skor ve devre çizgisi yok. Kadrolar'da çıkanın dakikası, asist, sakatlık ve oyuncu bağlantısı yok (done-1440-kadro.png). Kadrolar ve İstatistik izlemeden önce ve izlerken kapalı (match-ui.tsx:44). Bitmiş maçın anlatımı 90'dan geriye sıralı ve 'Değişiklik' iki kez yazıyor (done-390-sheet.png). Klasör: <geçici>/lab/shots-mac-ekrani/.

Öneri: match-ui.tsx: kulüp adının altına golcüler ("Fred 28'", en çok üç satır, 14 px, soluk) ve kırmızı kart işareti; canlıda yalnız görünen olaylardan. Önemli Anlar'da golün altına küçük 'Asist Oosterwolde, 1-0', 45'te ince 'Devre Arası 1-0' satırı. Kadrolar: "58' çıktı", asist simgesi, ad /player/<id> bağlantısı; puansız hâli izlemeden önce ve izlerken de açık. İstatistik canlıda görünen olaylardan sayılsın. replay.tsx: maç bitince Feed eskiden yeniye sıralansın, metnin başındaki 'Değişiklik: ' atılsın; nabızda kart ve gol aynı dakikadaysa 8 px yan yana dursun.

Dosyalar: /home/user/elevenforge/app/(app)/match/match-ui.tsx, /home/user/elevenforge/app/(app)/match/replay.tsx, /home/user/elevenforge/app/(app)/match/match.module.css


## 15. Bildirim, sayfanın sakladığı sonucu söylüyor

Tür: hata, önem: 2

Kanıt: lib/push-dispatch.ts:31-60: başlık 'Galibiyet' ya da 'Mağlubiyet' artı emoji, gövde tam skor, adres /match. Açılan sayfa ise 'Maç oynandı, sonucu izlemeden görmeyeceksin.' diyor. Emoji ayrıca arayüz kuralına aykırı. Koddan okundu; bildirim anahtarı olmadığı için cihazda denenmedi.

Öneri: push-dispatch.ts: başlık 'Maçın Oynandı', gövde '3. hafta, Çorum FK - Fenerbahçe. Sonucu izlemeden görme.', adres /match/<fixtureId>. dispatchMatchPush girdisine fixtureId ve weekNumber eklensin (çağıran lib/jobs/match-day.ts:172). Kupa maçı için aynı metin, hafta yerine tur adı.

Dosyalar: /home/user/elevenforge/lib/push-dispatch.ts, /home/user/elevenforge/lib/jobs/match-day.ts


## 16. Her üç maçın birinde maçın oyuncusu kaleci

Tür: denge, önem: 2

Kanıt: ratings.ts, 594 maç: 194'ünde (%33) kaleci seçildi, 81'i en çok üç kurtarışla; stoper %2, sol bek %1, sağ bek %2. Kaleci puan ortalaması 7,03, stoperin 6,37. Bitiş ekranının tek cümlesi bu olduğu için sürekli göze çarpıyor. Neden: her kurtarış 0,16 + xg * 0,8 puan (match.ts:630), gol yememe payı kalecide 0,6 (match.ts:944).

Öneri: match.ts:630'da 0.16 yerine 0.04, match.ts:944'te kaleci payı 0.6 yerine 0.4. Kayıtlı puanlardan geri hesap (motm.ts): kaleci payı %33'ten %11'e, kaleci ortalaması 6,63'e iniyor. Yalnız yeni maçları etkiler, eski kayıt değişmez. Puan ayrıca form ve değere girdiği için öteki denge ölçümleriyle birlikte denensin.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts
