# ElevenForge ROUTEMAP

Projenin durumu burada tutulur. Yeni oturum önce bu dosyayı okur ve sıradaki
işten devam eder. Çoğu işin ölçümü ve önerilen çözümü `docs/denetim/` altındaki
raporlarda. Raporlar düzeltmelerden ÖNCE yazıldı: bir maddeye başlamadan koddan
hâlâ geçerli mi bak. `<geçici>` ile başlayan yollar artık yok.

Son güncelleme: 24 Aralık 2026.

## Durum

| Alan | Durum |
|---|---|
| Sakin arayüz (bütün ekranlar) | Yayında |
| Maç motoru, bot, pazar, gelişim kuralları | Yayında, ince ayar kaldı |
| Oyun günü (zamanlayıcı, elle oynatma, geride kalan lig) | Yeniden kuruldu |
| Maç ekranı ve saha hareketi | Yeniden kuruldu, taze gözle incelenmedi |
| Taktik ekranı | Yeniden kuruldu, taze gözle incelenmedi |
| Giriş, hesap, hız, sohbet | Yenilendi, taze gözle incelenmedi |

## Kurallar (sahibinin istekleri)

- Ekranlar sakin kalır: ekran başına tek iş, tek dolu düğme, düz satırlar;
  ikincil içerik pencerede ya da sekmede. İlk tasarım "çok karmaşık" diye reddedildi.
- Parça parça commit yok: iş bitince tek commit, sonra `main`.
- Arayüzde emoji, uzun çizgi ve uydurma sayı yok. Başlıklar Title Case.
- Dokunulmaz: dakika yapısı, gol ile xG ilişkisi, ev avantajı, skor dağılımı.
- Şema ve migration değişmeden, eski kayıtlarla uyumlu.
- GitHub'daki saatlik tetikleyici bilerek kapalı (`b30cc2a`), açılmaz.

## Nasıl Çalışır

- Oyun günü tek yerde: `lib/jobs/game-loop.ts`. Üç çağıran var: günlük
  zamanlayıcı (`/api/cron/daily`), oyunu açan menajer (`/api/league/tick`) ve
  Haftayı Oyna düğmesi (`dashboard/actions.ts`). Bir gün yaklaşık 65 sorgu.
- Para yalnız `lib/money.ts` üzerinden, transfer yalnız `lib/transfer-deal.ts` üzerinden geçer.
- Kupa maçı da `fixtures` tablosuna `division: 0` ile yazılır. Lig sorgusu
  `division` süzmeli, yoksa kupa maçı tabloya karışır.
- Kontrol: `npx tsc --noEmit`, `npx eslint .`, `npm run test:all`, `npm run test:season`, `npm run build`.

## Sıradaki İşler

Üstteki daha değerli.

### 1. Yeni Kurulan Ekranları Taze Gözle İncele

Birleşik sürümde 15 sayfa × 2 genişlik × 2 tema açıldı: hata ve taşma yok. Lig
saati, hafta oynatma, sohbet, taktik kaydı ve teklifler tarayıcıda denendi.
Bağımsız ikinci bir göz bakmadı.

- [ ] Maç ekranı ve hareketi: hareket yeniden yazıldı, ekranın kendisi (düzen, sonuç, sekmeler) `mac-ekrani.md`ye göre bir tur daha ister. Bir maçı baştan sona 1x izle; azaltılmış hareketi ve yatay telefonu dene. Yavaş telefonda uzun kupa maçı 55 kareye düşüyordu; boşta kalan telefon kuralları silindi, sonra yeniden ölçülmedi.
- [ ] Taktik ekranı: hesap ve kayıt bitti. `taktik.md` 5, 7, 11, 12, 15, 16 açık; 6'nın hesabı hazır (`expectedGoals`, `lib/engine/power.ts`), ekranda kullanılmıyor. Kayıt yuvası silinemiyor.
- [ ] Giriş, kayıt, şifre değiştirme, sohbet, bağlantı kopması (`oynanis.md`).
- [ ] 44 pikselden küçük kalan hedefler: Ödülü Al, transfer listesinde oyuncu adı, Kadro/Taktik/Son Maç bağlantıları.

### 2. Motorun İnce Ayarı (`motor.md`)

- [ ] Kim atar: şut ve kafa ağırlıkları mevkiye göre, üs 1,5.
- [ ] Kart ve hakem: sarı 0,03 + 0,05 × sertlik, kırmızı 0,0016, `refShift` kalkar.
- [ ] Sakatlık tablosu (taban 0,26), penaltı olasılığı, uzatma dakikaları.
- [ ] Yorgunluk 1,5 yerine 2,2; değişiklik dakikaları 57, 65, 73, 81.
- [ ] Maç puanları mevkiye göre (`mac-ekrani.md` 16: her üç maçın birinde maçın oyuncusu kaleci).
- [ ] Değişiklikten sonra `npm run test:balance` yeşil kalmalı.

### 3. Pazar Ekranı

- [ ] Ana sayfada Transfer satırı: en acil iş (biten artırma, bekleyen teklif), `?sekme=teklifler` bağlantısı.
- [ ] Satış ekranı botların vereceği en yüksek fiyatı `listingCapCents` ile söyler.
- [ ] Kabul Et için onay, telefonda artırma notları.
- [ ] `offers-panel.tsx` framer-motion yerine CSS geçişi: transfer sayfasının betiği yaklaşık 50 KB iner.
- [ ] `market-tab.tsx` ve `sell-tab.tsx` penceresinde `autoFocus` çalışmıyor (pencere açılmadan uygulanıyor).

### 4. Oynanış (`oynanis.md`, `botlar.md`)

- [ ] Sezon sonu özeti: `season_history` kaydından, yeni sezonun ilk gününde.
- [ ] Ana sayfada son maç satırı ve Maçı İzle bağlantısı.
- [ ] Kovulan menajere lobide açıklama.
- [ ] Kulüp sayfasında bot menajerin oyun anlayışı (`AiTrait.blurb` hazır).
- [ ] 1. Lig şampiyonuna ödül ve kupa; gol krallığı iki ligde ayrı sayılsın (`oynanis.md` 14, 15).
- [ ] Bot skora göre oyuncu değiştirsin (`botlar.md` 13).
- [ ] Penaltıcı, serbest vuruşçu ve kaptan seçimi (`motor.md` 14); şema gerektirir, önce sahibine sor.
- [ ] Kiralık ve oyuncu artı para takası; büyük iş, önce sahibine sor.

### 5. Sunucu

- [ ] Kulüpsüz oyuncu havuzu dört sezonda 24'ten 127'ye çıkıyor (`npm run test:longevity`); sezon geçişindeki ayıklama sıkılaşmalı.
- [ ] Bölge: işlevler iad1'de, veritabanının bölgesi günlük görevin yanıtında (`databaseRegion`) yazar. Farklıysa aynı bölgeye alınmalı.

- [ ] Yeni oyun günü gerçek Neon üzerinde henüz izlenmedi: ilk günlük görevin (18:10 UTC) kaydına bak, 500 ya da süre aşımı var mı.
- [ ] Giriş ve davet kodu sınırları süreç içinde tutulur; birden çok sunucu örneğinde gevşer. Şifre değişince öteki cihazlardaki oturum kapanmıyor.
- [ ] `revalidatePath` yapan eylemden sonraki gereksiz `router.refresh()`: `free-agents-list.tsx`, `player-sheet.tsx`, `streak-banner.tsx`, `press-widget.tsx`.

## Sahibinden Beklenenler

- Bildirimler için VAPID anahtarları (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
- Şifre sıfırlama için e-posta servisi seçimi; bugün şifresini unutan geri dönemez.
