# gelisim denetimi, 5.5/10

Ekran sakin ve düzenli: kadro, oyuncu penceresi, karşılaştırma, sakat/cezalı süresi iyi çalışıyor. Altındaki mekanik ise menajerlik oyunu bilen birini kısa sürede düşürür. Maçta oynamak sezon içinde sıfır gelişim veriyor. Dostluk maçı antrenmandan 3,6 kat güçlü ve özellikleri değiştirmeden güç sayısını şişiriyor. 'En çok X olur' yazısı yanlış. Antrenmanın sonucu hiçbir yerde görünmüyor. Elle oynatılan haftada sakatlık ilerlemiyor. 10 için kalan üç şey: (1) Gelişimi süreye bağlamak, tavanı gerçek tavan yapmak, dostluk açığını kapatmak. (2) 'Neden gelişti, kimi almalıyım, geleceği ne' sorularına ekranda tek satır cevap vermek. (3) Oyuncu ömrünü tamamlamak: sakatlıktan eksik dönüş, düşüş ve emeklilik eğrisi, haber verilen ve numaralı altyapı, mevki öğretme.

## Ölçümler

SEZONLUK GÜÇ DEĞİŞİMİ, bugün (antrenmansız oynayan / antrenmansız oynamayan / antrenmanda tesis 1 / antrenmanda tesis 5 + 3 yıldız antrenör):
17y 55/80: +4,0 / +3,5 / +12,1 / +18,2. 19y 65/85: +4,0 / +2,8 / +9,4 / +13,7. 21y 70/82: +2,3 / +1,3 / +6,7 / +10,4. 23y 75/82: +0,7 / +0,4 / +4,2 / +6,5. 25y 78/82: +0,4 / +0,2 / +2,4 / +3,9. 27y 80/82: 0 / 0 / +1,8 / +2,6. 31y: -0,4. 33y: -0,8. 35y santrfor: -1,1. 35y kaleci: -0,4.
KARİYER ZİRVESİ: sıradan 55/70 hep antrenmanda (T5K3) 89; 55/85 antrenmansız oynayan 78 (tavanına varamıyor).
UZUN KOŞU S3 H33 -> S8 H19: Süper Lig ilk 11 75,4 -> 77,1. 1. Lig ilk 11 68,2 -> 74,9 (iki lig arası fark 7,2 -> 2,2). 85+ oyuncu 5 -> 15, en iyi 87 -> 93. Oyuncu 924 -> 1361, serbest 26 -> 412, 35 yaş üstü 13 -> 164.
SAKATLIK (takım başına 34 maç, 95 kondisyon): 3,4 sakatlık, ortalama 4,2 gün, 15 kayıp oyuncu-maç. Fizyo 1/2/3: 2,6 / 2,2 / 1,6 sakatlık. Kondisyon 75: 5,0. Kondisyon 60: 7,6. Sertlik 4: 5,0.
ETKİ (34 maçta puan farkı): moral 5'e karşı 3: 7; 5'e karşı 1: 20. Kondisyon 95'e karşı 75: 17; 95'e karşı 60: 38. Güç +4: 26.
MAÇ PUANI: 60+ dakika oynayanda 7,6 üstü %11,2, 5,7 altı %4,9; yedekte 7,6 üstü %1,6.
SÜRE (S8): 20 yaş altı 241 oyuncunun 201'i hiç oynamamış. 'Düzenli oynayan' sayılan 539 oyuncunun 101'i dakikaların %35'inden azını oynamış.

## Dokunulmasın

Kadro ekranının düzeni: iki iş satırı, düz liste, pencere, karşılaştırma. İki temada da temiz, konsol hatası yok.
Kadro satırındaki 'Sakat, 4 gün' ve 'Cezalı, 2 maç'; taktikte sakat işareti ve 75 altı 'Yorgun' etiketi.
Kondisyon döngüsü: 90 dakikada 8,8 düşüş, yorgunluğa göre dolan yenileme, 95'e karşı 75'in 17 puanlık etkisi. Kararı gerçek kılıyor.
growthChance'in azalan verim biçimi ve odağın güce payı (overallShare). Yalnız sabitler değişsin.
Güç değişince değerin aynı anda yenilenmesi; sezon geçişinde tek kazanan güncelleme ve claimJob koruması.
Toplu SQL yazımı: yeni kurallar oyuncu başına ayrı UPDATE eklemesin.

## Denenmeyenler

Önerilen sayılar uygulama kodunda değil, bellekte sınandı. Lig evreninde transfer yok; gerçek koşuda 1. Lig bugünkü kuralla benim modelimden daha çok yükseldi (74,9'a karşı 72,0), o farkın bir kısmı transferden geliyor (tahmin).
Yeni sakatlık değerleri formülle hesaplandı, motorda koşulmadı. Moral kuralı ayrı bir zincir hesabıyla ayarlandı.
Basından her hafta prestij toplamak uzun koşuda oynanmadı, +25 beklenen değerdir. İnsan kulüpleri pasifken de S8'de prestij 100'e çıktı.
Elle oynatma ile günlük görevin aynı ligde birlikte çalışması yalnız koddan okundu: elle oynatılan haftalardan sonra maçsız günlerde antrenman zarı atılmaya devam ediyor.
Kupa maçlarının yükü, anlık bildirimler, canlı site ve Neon üzerindeki süreler denenmedi. Açık temada yalnız kadro, oyuncu penceresi ve antrenman görüldü.
Kaynak koda dokunulmadı; kendi sunucum ve betiklerim kapalı.


## 1. Dostluk maçı özellikleri değiştirmeden güç ve fiyat basıyor, aynı oyuncuya günde üç kez işliyor

Tür: hata, önem: 3

Kanıt: Ekranda: Kerem Aktürkoğlu 82 -> 83 oldu, Hız 92, Şut 85, Pas 83, Defans 75, Fizik 77 aynı kaldı, değeri 40M'dan 46M'ya çıktı. Maç motoru özellikleri okuduğu için sahada neredeyse aynı oyuncu.
Sunucu, listede olmayan ve kondisyonu 100 olan 18 yaşındaki Alperen Aslan için üst üste üç isteği de kabul etti (yerelde istek gövdesindeki kimlik değiştirildi): 56 -> 57, beş özelliği aynı.
Bellekte 34 gün, 19 yaş 65/85 santrfor: yalnız antrenman +5,8, yalnız dostluk (günde 3) +21,0. Bedel 15,3M, değer 1,0M -> 78M.
Ekran yalnız en yorgun beş oyuncuyu listeliyor ve maç oynayan yorgun oyuncu dinleniyor (+15 kondisyon): anlamı ters.
Kod: app/(app)/squad/actions.ts:153-188, lib/progression.ts:162-167.

Öneri: 1) actions.ts: ovrBump olunca antrenmanla aynı yazımı kullan: primaryAttr(role, position) +1 ve overall +1. lib/jobs/training.ts'teki kazanan yazımını ortak yardımcıya çıkar.
2) Kondisyonu +15 yerine -8 yap, fitness < 80 ise geri çevir. friendlies tablosunda oyuncu kolonu yok; bu kural göç istemeden tekrarı sınırlar (sürdürülebilir hız oyuncu başına günde bir).
3) lib/progression.ts:166 çarpanı 1,9 -> 0,6.
4) training-panel.tsx:58-66 listeyi 'süre bulamayan, kondisyonu 80 üstü, en çok gelişecek beş oyuncu' yap.
5) Alt yazı: 'Süre bulamayan oyuncu maç oynar: gelişir, morali artar, kondisyonu 8 düşer. €150K tutar.'

Dosyalar: /home/user/elevenforge/app/(app)/squad/actions.ts, /home/user/elevenforge/app/(app)/squad/training-panel.tsx, /home/user/elevenforge/lib/progression.ts, /home/user/elevenforge/lib/jobs/training.ts


## 2. Maçta oynamak geliştirmiyor, tek antrenman yeri her şeyi belirliyor, potansiyel tavan değil

Tür: denge, önem: 3

Kanıt: Antrenmanda olmayan oyuncu sezon içinde hiç değişmiyor. Yazın 19 yaş 65/85 oynarsa +4,0, oynamazsa +2,8; antrenmandaysa +9,4 ile +13,7.
Pasif Fenerbahçe'de Yiğit Efe Demir 22 yaş 74/82 iken 27 yaşında 75 oldu.
Tavan bağlamıyor: başta 21 yaş ve altındaki 178 oyuncunun 86'sı ekrandaki potansiyelini aştı. Berk Deniz Çukurcu 18 yaş 70/74 iken 87 oldu. 8. sezonda ligin en iyileri 1. Lig'de: Boluspor'da 20 yaşında 92, Iğdır'da 23 yaşında 93.
'Düzenli oynadı' ölçüsü sezonda 5 maç puanı (lib/progression.ts:170): S8'de bu sayılan 539 oyuncunun 101'i dakikaların %35'inden azını oynamış.

Öneri: Bellekte beş sezon sınanan takım:
1) lib/progression.ts BASE_CHANCE 0,22 -> 0,12; headroomFactor tavan sonrası 0,25 -> 0,05.
2) lib/engine/apply-player-updates.ts: age <= 25 ve overall < potential ise her maçta şans = growthChance(row, tesis 1, antrenör 0) * 0,40 * minutes/90 (puan 7,2 üstü x1,25, 6 altı x0,7). Kazanınca primaryAttr +1, overall +1, marketValueCents yenilenir.
3) summerChange: up = min(4, gap * share * (0,4 + 0,9 * süre payı)). Süre payı fixtures.stats_json.ratings[id].m toplamından gelir (342/342 maçta var, göç gerekmez).
Sonuç, 19 yaş 65/85 tesis 1: antrenman+oynar 8,6, yalnız oynar 6,1, yalnız antrenman 4,8, hiçbiri 1,6. Sıradan 55/70 zirvesi 89 -> 73. 55/85 antrenmansız oynayan zirvesi 78 -> 84. Beş sezon sonunda ilk 11: Süper Lig 75,1 -> 75,4, 1. Lig 68,0 -> 71,0 (bugünkü kuralla 72,0).

Dosyalar: /home/user/elevenforge/lib/progression.ts, /home/user/elevenforge/lib/engine/apply-player-updates.ts, /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/jobs/training.ts


## 3. 'Sıradaki Haftayı Oyna' sakatlığı ilerletmiyor

Tür: hata, önem: 3

Kanıt: Sekiz hafta üst üste oynattım (H19-26). Nélson Semedo sekizinde de 'Sakat, 4 gün' kaldı, Fred beş hafta 'Sakat, 1 gün', Marco Asensio dört hafta 'Sakat, 14 gün'. Cezalar ise doğru indi (Škriniar 2 maç -> 1 maç -> döndü).
Neden: injuryUntil duvar saatine göre yazılıyor (lib/engine/apply-player-updates.ts:129), playNextRound haftayı ilerletiyor ama bu tarihi kaydırmıyor (app/(app)/dashboard/actions.ts:84-100). Haftayı elle oynatan ligde sakat oyuncu o gün oynanan bütün maçları kaçırıyor.

Öneri: app/(app)/dashboard/actions.ts içinde runMatchDay'den ÖNCE, tek sorguyla: ligin status='injured' oyuncularında injury_until = injury_until - interval '1 day'. Önce kaydırmak şart: maçtan sonra kaydırılırsa yeni bir günlük sakatlık hiç maç kaçırtmadan iyileşir. İyileştirme bugünkü gibi runDailyTraining içinde kalsın. Test: 3 günlük sakat, üç elle oynatmadan sonra dönmüş olmalı ve tam üç maç kaçırmalı.

Dosyalar: /home/user/elevenforge/app/(app)/dashboard/actions.ts, /home/user/elevenforge/lib/jobs/training.ts


## 4. Antrenmanın sonucu hiçbir yerde yazmıyor: 'bu oyuncu neden gelişti' cevapsız

Tür: eksik, önem: 3

Kanıt: Sekiz haftada Taylan Aydın 66 -> 69, Sidiki Chérif 69 -> 71 oldu. Her haftanın tek bildirimi: 'Hafta 19 oynandı, 18 maç oynandı, gazete yayında'.
Sezon geçişinde yedi oyuncunun gücü değişti (Kanté 82 -> 81, Fred 79 -> 78, Brown 76 -> 77), ekranda iz yok.
runDailyTraining yalnız bir sayı döndürüyor (lib/jobs/training.ts sonu); app ve lib içinde antrenman kazancını anlatan tek metin yok. Oyuncu penceresinde ve sayfasında geçmiş ya da 'bu sezon' farkı yok.
Panoda antrenman satırı da yok: boş yer yalnız kadro ekranında fark ediliyor.

Öneri: 1) runDailyTraining: insan kulübü başına günde en çok bir feed_events satırı (eventType 'morale', clubId dolu): 'Antrenman: Taylan Aydın 67, Sidiki Chérif 70 oldu.' lib/queries/crew.ts:162 akışında 'Antrenman:' ile başlayanları ele, lig akışını doldurmasın.
2) Kadrodaki Antrenman satırının notu bu cümle olsun ('Taylan Aydın 67 oldu'), yer boşsa 'Orta sahada yer boş'. Aynı satırı panodaki Kulüp İşleri'ne ekle.
3) playNextRound bildirimine kendi kazananlarının adını koy.
4) 'Bu sezon +3': sezon geçişinde season_history.top_scorer_json içine kadronun güçlerini de yaz ({..., kadro: {id: güç}}). Bu kolon bugün yazılıyor ama hiçbir yerde okunmuyor, eski kayıt bozulmaz. Pencerede Güç satırında '69, bu sezon +3'.

Dosyalar: /home/user/elevenforge/lib/jobs/training.ts, /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/queries/crew.ts, /home/user/elevenforge/lib/queries/squad.ts, /home/user/elevenforge/app/(app)/squad/training-panel.tsx, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx, /home/user/elevenforge/app/(app)/dashboard/actions.ts


## 5. 'En çok 84 olur' yazısı yanlış: 35 yaşındaki oyuncuya büyüme vaat ediyor, gençte tutmuyor

Tür: hata, önem: 3

Kanıt: 8. sezonda: Leroy Sané 35 yaş '81, en çok 84 olur'. Ederson 37 yaş '83, en çok 85 olur'. Milan Škriniar 36 yaş '80, en çok 82 olur' (s8-yasli-rakip.png, s8-sakat-profil-ahmet.png).
Kulüplerdeki 30 yaş üstü 230 oyuncunun 139'unda potansiyel güçten büyük; Kadro ekranının Potansiyel sütunu da bunu basıyor. Neden: season.ts yazın gücü düşürürken potansiyeli yalnız %40 olasılıkla 1 indiriyor.
27-29 yaşta 121 oyuncu aynı durumda, oysa bu yaşta kendiliğinden gelişim sıfır.
Gençte de söz tutmuyor: 178 oyuncunun 86'sı yazan sayıyı geçti.
Mert Günok 37 yaş 76: 'en yüksek hâlinde' yazıyordu, sezon sonunda silindi.

Öneri: 1) lib/jobs/season.ts: newAge >= 30 ise newPot = newOvr. Eski kayıtlar için aynı kuralı lib/queries/squad.ts ve player-detail.ts okurken de uygula.
2) player-sheet.tsx:63 ve player/[id]/page.tsx:97 metni yaşa göre: 26 ve altı 'potansiyeli 80'; 27-29 'en verimli çağında'; 30 ve üstü 'gücü yaşla düşer'; sezon sonunda bırakma ihtimali olan 'sezon sonunda futbolu bırakabilir'.
3) Tavan sonrası çarpan 0,05'e inince (gelişim modeli bulgusu) 'potansiyeli' sözü de doğru olur.

Dosyalar: /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/queries/squad.ts, /home/user/elevenforge/lib/queries/player-detail.ts, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx, /home/user/elevenforge/app/(app)/player/[id]/page.tsx


## 6. Antrenman penceresi yanlış sayı gösteriyor ve seçim yaptırmıyor

Tür: sunum, önem: 3

Kanıt: 'Taylan Aydın, haftada +1,3' yazıyor. Oyunda hafta bir maç günüdür, gerçek beklenti haftada +0,18. Sayı yedi kat büyük: weeklyGain günlük şansı 7 ile çarpıyor (lib/progression.ts:123).
Odak Hız yapılınca stoper Kuzey Yıldız'da '+1,5' aynen kaldı, oysa hızın güce payı 0,22. Kalecide hızın payı 0, yine '+0,1' yazıyor (1440-antrenman-odak.png).
Pencere her mevkiden tek isim öneriyor; yaş, potansiyel ve alternatif yok. Başkası için 'kadroda adına dokun' deniyor ama oyuncu penceresinde de kazanç yazmıyor: iki genci karşılaştıracak sayı hiçbir ekranda yok.

Öneri: 1) lib/progression.ts: seasonEndOverall(p, ctx, kalanHafta, odak): her haftada o += growthChance({...p, overall: o}, ctx) * overallShare(odak). Rastgele koşunun ortalamasıyla aynı çıktı (68,83 ve 68,83).
2) Satır metni: 'Stoper, 20 yaş, 66. Sezon sonunda yaklaşık 69.' Payı 0,05 altı odakta 'Gücü değişmez, hızı artar.'
3) 'Çıkar' yanına 'Değiştir': aynı pencerede ikinci adım (staff-widget.tsx'teki onBack kalıbı), o mevkinin oyuncuları kazanca göre sıralı: ad, yaş, güç, sezon sonu güç.
4) Oyuncu penceresine tek satır: 'Antrenmanda: sezon sonunda yaklaşık 75'.

Dosyalar: /home/user/elevenforge/lib/progression.ts, /home/user/elevenforge/app/(app)/squad/training-panel.tsx, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx, /home/user/elevenforge/app/(app)/squad/page.tsx


## 7. Sakatlanan ya da ceza alan oyuncu antrenman yerini sessizce kaybediyor

Tür: hata, önem: 2

Kanıt: Bartuğ Elmaz H20'de 'Cezalı, 1 maç' oldu, H21'de döndü ama artık antrenmanda değildi. Bildirim yok; menajer kadroya bakmazsa yer sezon boyu boş kalır.
Neden: status tek kolon. recoveredStatus ve decrementSuspensions yalnız suspended, listed, active döndürüyor (lib/engine/apply-player-updates.ts:30-56).
Sıklık: 33 haftada kulüp başına 9,0 ceza (106 kırmızı, 218 beş sarı) ve 3,4 sakatlık. Oynayan bir antrenman oyuncusu sezonda yaklaşık bir kez yerini kaybeder.

Öneri: 1) toggleTraining: alırken training_focus boşsa primaryAttr yaz, çıkarırken NULL yap. Dolu odak 'antrenman yeri onun' demek olur.
2) listedOrActive ifadesine dal ekle: training_focus dolu ve aynı kulüpte aynı mevkide status='training' başka oyuncu yoksa 'training'.
3) Transferde (settledStatus kullanılan yerler) training_focus'u NULL yap.
4) setTrainingFocus yalnız status='training' oyuncuda çalışsın.
5) Antrenman satırı sakat oyuncuyu 'Elmaz cezalı, dönünce sürer' diye yazsın.

Dosyalar: /home/user/elevenforge/lib/engine/apply-player-updates.ts, /home/user/elevenforge/app/(app)/squad/actions.ts, /home/user/elevenforge/lib/transfer-move.ts, /home/user/elevenforge/lib/ai/manager.ts


## 8. Botların antrenman yerleri tavanını doldurmuş oyuncuda kilitli

Tür: denge, önem: 2

Kanıt: S3 H33: 122 antrenman oyuncusunun 43'ü tavanındaydı. S8 H19: 133'ün 112'si tavanında, 31'i 24 yaş üstü.
Aynı anda bot kulüplerinde 21 yaş altı ve gelişim payı 12+ olan 90 genç bekliyor; 80'inin mevkisindeki yer bu kilitli oyuncularda: Deniz Akgün 18 yaş 59/92, Barış Sezer 20 yaş 63/91.
Neden: developClub, mevkide antrenman oyuncusu varsa hemen geçiyor (lib/ai/manager.ts:492-493); yer yalnız sakatlık ya da cezayla açılıyor.

Öneri: lib/ai/manager.ts developClub: her çalışmada mevcut oyuncuyu yeniden değerlendir. overall >= potential, age > 24 ya da aynı mevkide growthChance'i 1,3 katı olan ve potansiyeli daha yüksek bir genç varsa status='active' yap ve yeri yeni adaya ver. Aday sıralaması yalnız (potential - overall) yerine growthChance * min(potential - overall, 15) olsun. Doğrulama: 34 gün sonunda tavanındaki antrenman oyuncusu %10 altında kalmalı.

Dosyalar: /home/user/elevenforge/lib/ai/manager.ts


## 9. Moral yalnız yukarı gidiyor: oynamayan yıldız mutlu, sonuç ve süre sayılmıyor

Tür: denge, önem: 2

Kanıt: Moral yalnız maç puanına bakıyor (lib/engine/apply-player-updates.ts:102-110). S3 H33'te düzenli oynayan 698 oyuncunun 3'ü 2 ve altında.
Hiç oynamayan 124 oyuncunun 124'ü 4'te. S8'de ilk 11 ayarında olup hiç oynamamış 19 oyuncunun 18'i 4 ya da 5: Emre Bilgin 85 güç 5/5, Ederson 83 güç 5/5.
Etkisi var ama kullanılmıyor: moral 5'e karşı 3 sezonda 7 puan, 5'e karşı 1 20 puan. Bugün herkes 4-5 olduğu için moral bir karar doğurmuyor.

Öneri: Zincir hesabıyla ayarlanan kural:
1) Bugünkü puan kuralı kalsın. Oynayanlara maç sonucu eklensin: galibiyette %10 olasılıkla +1, mağlubiyette %12 olasılıkla -1 (apply-match.ts sonucu biliyor).
2) Oynamayan ama gücü ilk 11 ortalamasının 1 eksiği ve üstünde olan sağlam oyuncuda maç başına %10 olasılıkla -1, en az 2'ye kadar (tek toplu UPDATE).
3) 5'te olan her maç %12 olasılıkla 4'e döner; 3 altı günde %30 toparlanır (antrenör payı aynı).
Beklenen dağılım: güçlü takım ort. 4,3, orta 3,9 (2 ve altı %5), zayıf 3,4 (%15), yedek yıldız 2,8.
Pencerede Moral satırına tek neden: '2/5, süre bulamıyor'.

Dosyalar: /home/user/elevenforge/lib/engine/apply-match.ts, /home/user/elevenforge/lib/engine/apply-player-updates.ts, /home/user/elevenforge/lib/jobs/training.ts, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx


## 10. Basın toplantısı gerçeğe bakmıyor ve her hafta bedava ödül veriyor

Tür: hata, önem: 2

Kanıt: Soru kulüp, hafta ve sezonun özetinden seçiliyor (lib/press-conferences.ts:137). Fenerbahçe'ye 34 haftada 10 derbi sorusu gelecek, 2'si gerçek derbi haftasında; Galatasaray'da 8'de 0.
Şampiyon bitirdiğim sezonun ertesinde, 0. haftada soru: 'Son 3 maçta puan kayıpları var. Sebep ne?' (1440-basin.png).
Dört sorunun dördünde bütün kadroya +1 moral veren cevap, üçünde +1 prestij veren cevap var. 'Şampiyon olacağız' ikisini birden veriyor. Her hafta cevaplayan yaklaşık +25 prestij toplayabilir; lig şampiyonluğu +8 veriyor. Bir prestij 0,81M sezon bütçesi ve 1,3 yüzde puanı maç geliri.
Cevabın etkisi seçmeden önce yazmıyor.
Hafta oynatılınca soru yenilenmiyor: press-widget.tsx'teki useEffect boş bağımlılıkla bir kez çalışıyor.

Öneri: 1) pickPromptFor yerine bağlam: sıradaki rakip aynı şehirdense derbi; son 3 maçta 2 puan ve altıysa kötü form; 10. haftadan sonra ilk 3'teyse şampiyonluk; 21 yaş altı oyuncuya açık teklif varsa genç yetenek. Hiçbiri yoksa o hafta satır görünmesin.
2) Moral yalnız son maçta oynayanlara yazılsın, tek toplu UPDATE ile (bugün oyuncu başına ayrı UPDATE).
3) 'Şampiyon olacağız' risk taşısın: moral +1, sonraki maç kaybedilirse -1; prestij vermesin. Basından gelen prestij sezonda en çok +3.
4) Cevap altına ikinci satır: 'Moral yükselir, prestij düşer.'
5) Bileşene hafta numarasını prop olarak ver, useEffect ona bağlansın.

Dosyalar: /home/user/elevenforge/lib/press-conferences.ts, /home/user/elevenforge/app/(app)/dashboard/press-actions.ts, /home/user/elevenforge/app/(app)/dashboard/press-widget.tsx


## 11. Sakatlık çok seyrek ve iz bırakmıyor: oyuncu 100 kondisyonla dönüyor

Tür: denge, önem: 2

Kanıt: 34 maçta takım başına 3,4 sakatlık, ortalama 4,2 gün, toplam 15 kayıp oyuncu-maç (sürenin %4'ü). S3 H18'de ligde 7 sakata karşı 17 cezalı vardı; gerçek futbolda sakat cezalıdan belirgin fazladır.
Üç yıldızlı fizyo 8M karşılığı sezonda 11 oyuncu-maç kurtarıyor, almaya değmiyor.
Sakatken kondisyon doluyor: Marco Asensio 89 -> 97 -> 100, 14 gün sakatken. runDailyTraining 100 altındaki herkese yenileme veriyor (lib/jobs/training.ts, 2. adım); dönen oyuncu ilk maçta tam güçte.

Öneri: 1) lib/engine/match.ts:839 taban 0,105 -> 0,19. INJURIES ağırlıkları: darbe 3, adale 5, kasık 2, bilek 3, arka adale 2, diz bağı 0,5. Hesap: 6,5 sakatlık, 5,1 gün, 33 kayıp oyuncu-maç; fizyo 3 ile 3,0 sakatlık ve 9 kayıp. Fizyo 24 oyuncu-maç kurtarır, karar olur.
2) training.ts yenilemesine status <> 'injured' koşulu ekle; sakatlara günde -2, en az 60. Bir haftalık sakat 80'lerde, uzun süreli 60'ta döner; ilk günler dinlendirme kararı ister (82 altında verim düşer, risk artar, bu zaten motorda var).
3) Pencerede dönen oyuncuya ek metin gerekmez: Kondisyon sayısı ve taktikteki 'Yorgun' etiketi yeter.

Dosyalar: /home/user/elevenforge/lib/engine/match.ts, /home/user/elevenforge/lib/jobs/training.ts


## 12. Oyuncular yaşlanıp gitmiyor: nüfus ve serbest havuz her sezon şişiyor

Tür: denge, önem: 2

Kanıt: 4,5 sezonda oyuncu 924 -> 1361, serbest 26 -> 412 (213'ü 32 yaş üstü), 35 yaş üstü 13 -> 164. Bir sezon sonunda 4 emekli, 80 genç.
Süper Lig ilk 11'lerinde 35 yaş üstü 5 -> 15. 31 yaşında 83 olan stoper 36'da ortalama 79; kadroyu yenileme baskısı yok.
Serbest Oyuncular sayfası güce göre ilk 120'yi alıp '120 oyuncu' yazıyor (lib/queries/free-agents.ts:25,84); 412 kişilik havuzda 18 yaşındaki 61/85 Burak Güneş 212. sırada, yani görünmüyor.

Öneri: 1) lib/jobs/season.ts emeklilik: y = yaş (kaleci -2); olasılık 34: 0,12, 35: 0,24, 36: 0,38, 37: 0,55, 38: 0,75, 39+: 1; gücü 78 ve üstüyse x0,6.
2) Kulüpsüz 32 yaş ve üstü bırakır; kulüpsüz 24 yaş ve altı, potansiyeli 74 altı ve bir sezondur boşta olan havuzdan çıkar.
3) summerChange düşüş olasılığı: 30-31 0,3, 32-33 0,7, 34+ 1,0; 34+ için ikinci puan 0,4 (kaleci 4 yıl kayık).
Bellekte beş sezon: nüfus 1003'te, serbest 51'de duruyor, ilk 11'de 35 yaş üstü 14,5 -> 6,3, Süper Lig ilk 11 75,4 (başta 75,1).
4) Serbest listede 21 yaş altı en yüksek potansiyelli 10 oyuncuyu sınırdan bağımsız ekle ve gerçek toplamı yaz.

Dosyalar: /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/progression.ts, /home/user/elevenforge/lib/queries/free-agents.ts


## 13. Altyapı ve emeklilik menajere söylenmiyor; gençler numarasız ve adları yineleniyor

Tür: eksik, önem: 2

Kanıt: Sezon geçişinde Mert Günok (37, 76) kadrodan silindi, Kuzey Yıldız ve Yunus Çelik geldi. Tek iz lig akışında: '4 oyuncu emekli oldu, altyapıdan 80 genç çıktı'. İsim yok, önceden uyarı yok (1440-yeni-sezon-kadro.png).
youth.ts jerseyNumber yazmıyor: S8'de 949 kulüp oyuncusunun 316'sı numarasız, formaları boş (s8-kadro.png'de Fenerbahçe'de 8 genç).
Ad havuzu 32 x 24: 542 yeni oyuncunun 223'ü adaş; kadın adı 'Işıl' 19 oyuncuda.
Tesis altyapı kalitesini etkilemiyor: herkese 48-61 güç ve %12 cevher şansı, seviye 4'ten sonra yalnız bir genç fazla. Koddaki yorum 'more and better' diyor.

Öneri: 1) season.ts: insan kulübü başına clubId'li feed satırı: 'Altyapıdan Kuzey Yıldız (54) ve Yunus Çelik (54) katıldı. Mert Günok futbolu bıraktı.' Sezon başında panodaki Kulüp İşleri'ne 'Altyapı, 2 genç katıldı' satırı; pencerede adlar, güç ve potansiyel.
2) youth.ts: kulübün boş numaralarından ver (40-99). Mevcut numarasızlara günlük görevde bir kez numara dağıt.
3) Adları lib/player-gen.ts havuzundan al, ligde olan adı tekrar çek, 'Işıl'ı çıkar. Özellikleri attributesFor(overall, role, r), ek mevkiyi rollSecondaryRoles(role, r) ile üret.
4) Kalite: overall + (tesis - 3), cevher şansı 0,04 + 0,02 * tesis (seviye 4'te bugünkü %12). Tesis penceresinin metni: 'Antrenman hızlanır, altyapıdan daha iyi gençler çıkar'.

Dosyalar: /home/user/elevenforge/lib/jobs/youth.ts, /home/user/elevenforge/lib/jobs/season.ts, /home/user/elevenforge/lib/player-gen.ts, /home/user/elevenforge/app/(app)/dashboard/upgrade-widget.tsx


## 14. Yeni mevki öğretme yok, ek mevki neredeyse hiç yok

Tür: eksik, önem: 2

Kanıt: 924 oyuncunun 15'inde ek mevki var (%1,6). secondary_roles kolonu hazır, motor okuyor, ama hiçbir yol doldurmuyor.
Değeri büyük: gerçek slotRating ile 80'lik oyuncu, sağ bekte stoper 74,1 -> 79,3; sol kanatta sol bek 57,4 -> 73,1; santrforda on numara 58,5 -> 74,4; ön liberoda merkez orta saha 75,6 -> 77,1.
Bugün diziliş değiştirmek isteyen menajerin tek yolu transfer.

Öneri: Göç gerekmez, training_focus metin kolonu:
1) Değer 'role:RB:0' biçiminde; sondaki sayı geçen gün. Eski kod bilinmeyen değeri birincil özelliğe düşürüyor, güvenli.
2) runDailyTraining: odak 'role:' ile başlıyorsa özellik zarı atma, günü artır. Süre: yakın mevki (KIN) 8, aynı grup 14, başka grup 24 gün; 28 yaş üstü x1,5. Dolunca secondary_roles'a ekle, odağı birincil özelliğe döndür, 'Levent Mercan artık stoper de oynar' yaz. En çok iki ek mevki, kaleci hariç.
3) Ekran: aynı odak seçicisinde ikinci grup 'Yeni Mevki': 'Stoper, 14 gün'. Satır metni: 'Stoperi öğreniyor, 9 gün kaldı'. Yeni düğme yok.
4) player-sheet.tsx:49 etiketi bu biçimi tanısın.
Takası gerçek: öğrenirken gücü artmaz.

Dosyalar: /home/user/elevenforge/lib/jobs/training.ts, /home/user/elevenforge/lib/attributes.ts, /home/user/elevenforge/app/(app)/squad/actions.ts, /home/user/elevenforge/app/(app)/squad/training-panel.tsx, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx


## 15. Oyuncu sayfasında maç sayısı, dakika ve sezon ortalaması yok; 'Sakat' süresiz

Tür: eksik, önem: 2

Kanıt: Sayfada yalnız 'Bu Sezon: 2 gol, 1 asist' ve son beş puan var. Kaç maç oynadığı, dakikası ve ortalaması yok; bir savunmacının sezonu okunamıyor. careerApps, careerGoals ve careerAssists tutuluyor, hiçbir ekranda yok.
Veri hazır: fixtures.stats_json.ratings her maçta oyuncu başına puan ve dakika tutuyor (S8'de 342/342 maç). Örnek hesap: Mert Şahin 19 maç, 1.710 dakika, ortalama 7,74.
Aynı oyuncu kadro satırında 'Sakat, 21 gün' iken sayfasında yalnız 'Sakat' (s8-sakat-profil-ahmet.png). Transfer için başka kulübün oyuncusuna bakan da süreyi göremiyor.

Öneri: 1) lib/queries/player-detail.ts: oyuncunun kulübünün bu sezonki biten maçlarından (en çok 34 satır) id ile m ve r topla. 'Bu Sezon' satırı: '19 maç, 1.710 dakika, ortalama 7,7', altında '3 gol, 1 asist'. Sezon ortasında transfer olanlar için sorguyu ligin maçlarında id geçenlerle sınırla.
2) 'Kariyer' satırı: careerApps, careerGoals, careerAssists.
3) lib/queries/squad.ts içindeki outFor'u dışa aç, sayfada 'Sakat, 21 gün' ve 'Cezalı, 2 maç' yaz.
4) Kadro penceresinde 'Son Maçlar' altına aynı ortalama gelsin.

Dosyalar: /home/user/elevenforge/lib/queries/player-detail.ts, /home/user/elevenforge/lib/queries/squad.ts, /home/user/elevenforge/app/(app)/player/[id]/page.tsx, /home/user/elevenforge/app/(app)/squad/player-sheet.tsx


## 16. Telefonda sıralama ölçütü görünmüyor, kondisyon sırası ters

Tür: sunum, önem: 2

Kanıt: 390 genişlikte 'Kondisyona Göre' seçince sıra değişiyor ama satırda yalnız Güç var: 76, 78, 77, 69, 84 (390-sirala-kondisyon.png). Yaş, Değer ve Potansiyel de aynı. squad.module.css:93 ortadaki bütün sütunları gizliyor.
Telefonda yorgun oyuncu listede hiç belli olmuyor; tek tek pencere açmak gerekiyor.
Kondisyon sırası en dinci başa koyuyor (squad-ui.tsx:17), oysa menajer yorgunu arar.

Öneri: 1) Listeye data-sort={sort} ver. Telefonda sağdaki tek sütun seçilen ölçütü göstersin, başlığı da onunla değişsin (Güç, Yaş, Değer, Kondisyon, Potansiyel). Satır yine iki parça kalır, sakinlik bozulmaz.
2) SORTS.fit sırasını (a.fit ?? 0) - (b.fit ?? 0) yap: en yorgun başta.
3) 75 altı kondisyonda mevki yanına taktik ekranındaki gibi 'Yorgun, 68' yaz (StatusMark, yalnız başka durumu yoksa).

Dosyalar: /home/user/elevenforge/app/(app)/squad/squad-ui.tsx, /home/user/elevenforge/app/(app)/squad/squad.module.css, /home/user/elevenforge/app/(app)/squad/shared.tsx
