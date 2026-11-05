# Araştırma — Sanatsal Tur: Kaydırma, Detay, Alan Kullanımı  (2026-11-05)

## Soru
ElevenForge ekranlarına performansı bozmadan (yalnız transform/opacity/clip-path) hangi somut görsel detaylar eklenebilir?

## Teknik Zemin (kaynaklı)
| Konu | Bulgu | Kaynak |
|------|-------|--------|
| Kaydırma çizelgesi | `scroll()`/`view()`; Chrome/Edge 115+, Safari 26; Firefox yalnız TP. `@supports` şart | https://developer.chrome.com/docs/css-ui/scroll-driven-animations |
| `animation` kısayolu | `animation-timeline` kısayoldan SONRA yazılmalı, yoksa sıfırlanır | https://flaviocopes.com/css-scroll-driven-animations/ |
| Route geçişi | Next 16.2: `experimental.viewTransition` + `import { ViewTransition } from 'react'`; `<Link transitionTypes>`; deneysel | `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md` |
| Sticky gölge | `container-type: scroll-state` + `@container scroll-state(stuck: top)`; Chrome 133+, Baseline değil | https://developer.chrome.com/blog/css-scroll-state-queries |
| Sayı animasyonu | `@property --n { syntax:'<integer>' }` + `counter()`; destek yoksa son değer görünür | https://css-tricks.com/?p=322391 |
| Çizgi çizme | `pathLength="1"` + `stroke-dasharray:1; stroke-dashoffset:1→0` | https://css-tricks.com/?p=301196 |
| Sıra değişimi | FLIP: ölç → yeni yerde ölç → transform ile tersle → oynat | https://creativebloq.com/features/create-animations-with-the-flip-technique |

## Fikirler (ekrana göre)

### Global kabuk
1. **Yönlü route geçişi** — İleri gezintide yatay kayma, geride ters; panel başlığı `name` ile morph (ör. kadro kartı → oyuncu profili). Yapım: `<ViewTransition>` + `transitionTypes={['nav-forward']}`; `::view-transition-old/new` yalnız transform/opacity. Kaynak: Next yerel rehberi (yukarıda), https://nextjs.org/docs/app/guides/view-transitions
2. **Okuma/kaydırma çubuğu** — Uzun sayfalarda (gazete, istatistik) üstte 2px çizgi. Yapım: `transform-origin:left; animation: grow linear; animation-timeline: scroll(root)` → `scaleX(0→1)` (width değil). Kaynak: https://developer.chrome.com/docs/css-ui/scroll-driven-animations — ekosistemde `snippets/scroll-progress` zaten var, onu uyarla.
3. **Grain** — Koyu zeminde ince tane. Yapım: SVG `feTurbulence` data-URI, düşük opaklık, `body::after`, `pointer-events:none`. **`mix-blend-mode` YOK** (mistakes #90). Kaynak: dev-starter `guides/03-theming.md` + mistakes #90 (dış kaynakla doğrulanamadı).
4. **İşaretçi ışığı (spotlight)** — Glass panelde imleci izleyen hafif ışık, yalnız kenarda. Yapım: `--x/--y` değişkeni + `::before` radial-gradient, `mask-composite` ile sadece border. Kaynak: https://dev.to/ibelick/crafting-a-modern-spotlight-effect-with-react-and-css-h1h — `@ahmetakyapi/ui` `useSpotlight` hazır. Linear'ın kendi uygulaması doğrulanamadı.
5. **Sticky başlık "yapıştı" gölgesi** — Tablo başlığı/üst bar takılınca ayırıcı çizgi belirir. Yapım: scroll-state sorgusu, destek yoksa hep görünür çizgi. Kaynak: https://modern-css.com/sticky-snapped-styling-without-javascript/

### Dashboard hero
6. **Maç kartı derinliği** — Kaydırırken hero kartı hafif küçülür ve solar (sahneden çıkış). Yapım: `animation-timeline: view(); animation-range: exit 0% exit 100%` → `scale(1→.96)`, `opacity(1→.6)`. Kaynak: https://developer.chrome.com/docs/css-ui/scroll-driven-animations
7. **Geri sayım hanesi yuvarlanması** — Değişen hane dikey yuvarlanır (Apple Sports'un sade, tek bakışlık skor dili). Yapım: her hane `overflow:clip` sütun, `translateY(-n*1em)`; JetBrains Mono `tabular-nums`. Kaynak: https://appleinsider.com/articles/24/02/21/apple-designed-its-new-sports-app-to-be-fast-and-simple — `snippets/rolling-number` mevcut.

### Tablolar (puan, transfer, istatistik)
8. **Satır girişi** — Satırlar görünüme girerken 8px yükselip belirir. Yapım: `tr { animation: rise both; animation-timeline: view(); animation-range: entry 0% entry 60% }`; kaydırma kabı `overflow:auto` sarmalayıcı. Kaynak: https://modern-css.com/scroll-linked-animations-without-a-library/
9. **Bölge rayı** — Puan tablosunda Avrupa/düşme bölgelerini sol kenarda 3px dikey ray (tek renk, satır boyu boyunca birleşik). Yapım: `<tbody>` grupları + `box-shadow: inset 3px 0 var(--zone)`. Kaynak: form/renk kodlu tablo örneği https://www.renderfoot.com/standings/premier-league — DİKKAT: slop-scan "tek taraflı vurgu şeridi"ni yakalar; kart kenarı değil veri bölgesi olduğu `slop-ok` gerekçesiyle yazılmalı.
10. **Sıra değişimi FLIP** — Hafta sonucu sonrası satırlar yeni yerine kayar, yanında ▲2/▼1 mono rozet. Yapım: motion `layout` prop'u ya da manuel FLIP (`translateY` farkı). Kaynak: https://creativebloq.com/features/create-animations-with-the-flip-technique
11. **Form noktaları** — Son 5 maç G/B/M küçük daireler, en yeni sağda. Yapım: 5 `span`, renk token'ı + harf (renk körlüğü için). Kaynak: https://www.renderfoot.com/standings/premier-league

### Taktik tahtası (SVG saha)
12. **Biçme şeritleri** — Çim bantları. Yapım: `repeating-linear-gradient(90deg, …)` sert duraklı, iki yakın yeşil ton, düşük kontrast. Kaynak: https://dev.to/fasosnql/css-challenge-1-3d8g — not: veri paneli değil zemin dokusu; degrade kuralıyla çelişirse SVG `<pattern>` ile düz bantlar.
13. **Diziliş morph'u** — 4-4-2 → 4-3-3 geçişinde düğümler yeni koordinata süzülür (FM26'nın top bizde/rakipte ayrı şekil özelliği). Yapım: `<g style="transform: translate(x,y)">` + `transition: transform 400ms`. Kaynak: https://www.tech360.tv/football-manager-26-unveils-major-redesign-for-modern-players
14. **Oyuncu düğümü halkası** — Seçili/kondisyonu düşük oyuncuda dış halka. Yapım: ikinci `<circle>` `stroke` + `opacity`/`scale` nabzı; filtre (`drop-shadow`) yerine statik halka. Kaynak: https://css-tricks.com/?p=301196 (stroke tekniği)

### Maç tekrarı
15. **Momentum grafiği** — Dakika ekseninde iki takımın baskısı, ortadan yukarı/aşağı alan. Sofascore/FotMob'un "Attack Momentum"u: tehlikeli pas, şut, korner girdileri. Yapım: SVG `<path>` alan, `clip-path: inset(0 100% 0 0)` → tekrar zamanına bağlı açılır. Kaynak: https://www.sofascore.com/news/how-sofascores-attack-momentum-changed-sport-analysis
16. **Skor flip'i + gol anı** — Gol olunca hane yuvarlanır, skor kartı bir kez kısa parlar (opacity katmanı), yorum satırı vurgulanır; sarsıntı/konfeti yok. Yapım: rolling-number + `::after` opacity 0→.4→0 (600ms). Kaynak: https://appleinsider.com/articles/24/02/21/apple-designed-its-new-sports-app-to-be-fast-and-simple
17. **Oyuncu reyting rozeti** — 6–10 ölçeğinde renk bandlı mono rozet. Kaynak: https://www.sofascore.com/news/sofascore-player-ratings , https://www.flashscore.com/promobox/12954/?sport=10

### Kupa ağacı
18. **Yol aydınlatma** — Takım üzerine gelince/seçince tüm düğüm ve bağlantılar vurgulanır, gerisi solar; elenen takımın yolu kaybettiği yerden sonra gri. Yapım: bağlayıcı `<path pathLength=1>` dashoffset çizimi + kapsayıcıda `:has([data-team=x]:hover)` ile diğerleri `opacity:.35`. Kaynak: https://vp0.com/blogs/esports-tournament-bracket-ui-react-native/ , https://npmjs.com/package/bracketry

### Finans / istatistik
19. **Sparkline çizimi** — Gelir/gider kartında küçük çizgi, görünüme girince soldan çizilir; son nokta dolu daire. Yapım: `pathLength=1` dashoffset + `animation-timeline: view()`. Kaynak: https://css-tricks.com/?p=301196
20. **Sayaç girişi** — Bütçe rakamı görünüme girince sayar. Yapım: `@property` integer + `counter()`. Kaynak: https://css-tricks.com/?p=322391

### Gazete / Footer
21. **Gazete clip-path açılışı** — Manşet bloğu yukarıdan aşağı `clip-path: inset(0 0 100% 0 → 0)` ile açılır. Kaynak: https://scour.ing/@tyler/p/https://css-tricks.com/creating-scroll-based-animations-in-full-view
22. **Footer** — Büyük kulüp adı/mono sezon künyesi, view() ile `translateY` 24px→0 sakin giriş. Kaynak: https://developer.chrome.com/docs/css-ui/scroll-driven-animations

## Kaçın
- **Hareketli/sticky katmanda `backdrop-filter`**: her karede arkayı yeniden bulanıklaştırır; sticky başlıkta jank, Firefox'ta tablo hücrelerinde ağır. Glass yalnız statik kartta, aynı anda az sayıda. https://github.com/marinom2/lightnode/pull/175 , https://bugzilla.mozilla.org/show_bug.cgi?id=1718471
- **width/height/top/margin animasyonu**: compositor kazancını yok eder. https://specification.website/spec/performance/scroll-driven-animations/
- **`overflow:hidden` kap**: `view()`/sticky'yi sessizce öldürür → `overflow: clip` (mistakes #109).
- **Grain'de `mix-blend-mode`** (mistakes #90); her yerde `will-change`.
- **Çok sayıda `view-transition-name`** aynı anda: maliyeti kaynakla doğrulanamadı; ihtiyat için yalnız morph eden 1-2 öğe, DevTools ile ölç.
- Tarayıcı geri tuşu `transitionTypes` taşımaz → yönlü kayma oynamaz; tasarım buna dayanmasın (Next yerel rehberi).
- **AI slop**: gökkuşağı/veri panelinde degrade, emoji, `scale(0)` girişi, `transition-all`, her öğeye stagger, sürekli nabız atan glow (dev-starter `scripts/slop-scan.sh`).
- `prefers-reduced-motion: reduce`: konumsal hareketi kaldır, opacity crossfade kalsın (Next rehberi önerisi).

## Öneri
Önce CSS-yalnız üçlü: (2) kaydırma çubuğu, (8) satır girişi, (19) sparkline — sıfır JS, `@supports` arkasında, Firefox'ta statik kalır. Sonra (1) route geçişi deneysel bayrakla ve yalnız kadro→profil morph'u. Maç ekranında (15)+(16) en yüksek "oyun hissi" getirisi.

## Ne Zaman Yanlış Olur
- Firefox kullanıcı payı yüksekse kaydırma efektleri görünmez; tasarım efektsiz hali birincil kabul etmeli.
- `experimental.viewTransition` kırılırsa (deneysel) route geçişi tek bayrakla kapatılabilir olmalı.
- Düşük güçlü mobilde glass + grain + spotlight birlikte; spotlight yalnız `(pointer: fine)`.

## Öne Çıkma Fırsatı
Momentum grafiğinin maç tekrarı zaman çizelgesine bağlanması ve kupa ağacında "takımını izle" yol aydınlatması. Kaynaklarda bunlar canlı skor uygulamalarında var (Sofascore, VP0 yazısı), menajer oyunu web arayüzünde örneği doğrulanamadı.

## Çelişki Notları
- Biçme şeritleri ve spotlight radial'ı degrade kullanır. decisions.md "degrade üç yerde, veri paneli taşımaz" kuralıyla çelişebilir; zemin dokusu/etkileşim ışığı istisnası kullanıcı kararı.
- Bölge rayı slop-scan'in tek taraflı şerit kalıbına takılır; gerekçeli `slop-ok` gerekir.
