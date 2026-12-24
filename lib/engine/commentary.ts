/**
 * Maçın Türkçe anlatımı.
 *
 * Bir maç gollerin arasındaki oyundur: motor kurtarışı, kaçan topu, korneri,
 * kartı da yazar, bu dosya onlara cümle bulur. Gol iki parçadır, önce atak
 * nasıl geldi, sonra nasıl bitti; aynı golcü kontrada ve kornerde farklı okunur.
 *
 * TON. Ölçülü. Her an aynı sesle bağırırsa hiçbiri duyulmaz; ses gole, golün
 * içinde de skoru değiştirene saklanır.
 *
 * DOĞRULUK. Cümle sahada çizilenin yanında okunur: "uzaktan" yalnız ceza sahası
 * dışından çekilen şutta, "bir kez daha" yalnız o oyuncunun önceki şutu
 * anlatıldıysa seçilir. Koşullu havuzlar bunun için ayrı durur.
 *
 * TEKRAR. Bir kalıp aynı maçta ikinci kez seçilmez.
 *
 * Bütün seçimler motorun tohumlu rastgeleliğinden gelir: aynı maç hep aynı
 * cümlelerle anlatılır.
 */

/** Pozisyonun nasıl geldiği; anlatımı da sahadaki çizgisi de buna göre. */
export type ShotOrigin =
  | "open" | "counter" | "corner" | "cross" | "solo" | "long" | "freekick" | "penalty";

/** Şutun sahadaki yeri ve geçmişi: cümle bunlarla çelişemez. */
export type ShotView = {
  /** Ceza sahasının dışından. */
  outside: boolean;
  /** Kaleye 9 metreden yakın. */
  close: boolean;
  /** Net gol pozisyonu. */
  big: boolean;
  /** Oyuncunun bu maçta anlatılmış bir şutu daha var. */
  again: boolean;
};

type GoalCtx = ShotView & {
  scorer: string;
  assister?: string;
  /** Pası veren kaleci mi: uzun top cümlesi buna göre. */
  fromKeeper: boolean;
  /** Top kalenin ortasına gitti: "ortaya vurdu" yalnız o zaman denir. */
  central: boolean;
  minute: number;
  scoringClubName: string;
  concedingClubName: string;
  runningHome: number;
  runningAway: number;
  derby: boolean;
  origin: ShotOrigin;
  /** Golden sonra skorun golü atan taraf için anlamı. */
  state: "opened" | "equalised" | "ahead" | "extended" | "consolation";
};

type Pool = readonly string[];

// ─── Gol: önce atak, sonra vuruş ────────────────────────────────────────

const BUILDUP: Record<ShotOrigin, Pool> = {
  open: [
    "Sabırlı bir kurulumdan sonra boşluk açıldı.",
    "Orta alanda üstünlük kuruldu, savunma geriye gömüldü.",
    "Ceza sahasının önünde paslar hızlandı.",
    "Oyun rakip yarı sahaya yerleşti.",
    "Savunma topu uzaklaştıramadı, atak sürdü.",
    "Birkaç pasla kaleye yaklaşıldı.",
  ],
  counter: [
    "Top orta sahada kapıldı, kontra başladı.",
    "Rakip hücumda kalmıştı, çıkış çok hızlıydı.",
    "Savunma yerleşmeden kaleye gidildi.",
    "Top kazanıldığı gibi ileri oynandı.",
    "Kontrada savunmanın arkası boş kaldı.",
  ],
  corner: [
    "Kornerde ceza sahası kalabalıktı.",
    "Kornerde savunma adamını kaçırdı.",
    "Köşe vuruşunda savunma topa geç çıktı.",
    "Duran topta savunma uyudu.",
  ],
  cross: [
    "Kanattan bindirme geldi.",
    "Kanatta boş alan bulundu.",
    "Rakip bek geride kaldı, kanat boşaldı.",
    "Kanattan gelen orta savunmayı aştı.",
    "Top kanada açıldı, savunma geç kaydı.",
  ],
  solo: [
    "Topu aldı ve taşımaya başladı.",
    "İlk adamı geçti, ikincisi de yetişemedi.",
    "Önü açıldı, kimse karşısına çıkamadı.",
    "Topla buluştu ve kaleye yöneldi.",
  ],
  long: [
    "Geriden uzun bir top geldi, savunma yanlış hesapladı.",
    "Uzun top savunmanın arkasına düştü.",
    "Uzun topta savunma geri koşamadı.",
    "Geriden tek vuruşla ileri oynandı.",
  ],
  freekick: [
    "Tehlikeli yerden serbest vuruş, baraj kuruldu.",
    "Ceza sahasının önünde serbest vuruş var.",
  ],
  penalty: [
    "Ceza sahasında temas var, hakem beyaz noktayı gösterdi.",
    "Hakem ekrana gitti ve kararını verdi.",
    "Hakem düdüğü çaldı, itirazlar sonuç vermedi.",
  ],
};
const BUILDUP_KEEPER: Pool = [
  "Kaleci uzun oynadı, top savunmanın arkasına düştü.",
  "Kaleciden uzun bir top geldi.",
  "Kaleci hızlı davrandı ve ileri oynadı.",
];

const FINISH = {
  assisted: [
    "{assister} son pası verdi, {scorer} tek dokunuşla bitirdi.",
    "{assister} gördü, {scorer} boş köşeye gönderdi.",
    "{assister} hazırladı, {scorer} tamamladı.",
    "Pas {assister}, gol {scorer}.",
    "{assister} çevirdi, {scorer} topu ağlara yolladı.",
    "{assister} araya oynadı, {scorer} kaleciyi geçti.",
    "{assister} topu önüne bıraktı, {scorer} sert vurdu ve attı.",
    "{assister} pası zamanında verdi, {scorer} köşeyi buldu.",
  ],
  assistedOutside: [
    "{assister} hazırladı, {scorer} ceza sahası dışından ağlara gönderdi.",
    "{assister} topu bıraktı, {scorer} uzaktan köşeyi buldu.",
    "{assister} pası verdi, {scorer} uzaktan vurdu, kaleci yetişemedi.",
    "{assister} gördü, {scorer} ceza sahası dışından attı.",
  ],
  corner: [
    "{assister} ortaladı, {scorer} kafayla tamamladı.",
    "{assister} iyi kesti, {scorer} kafayı vurdu ve top ağlarda.",
    "{assister} kullandı, {scorer} herkesten yükseğe çıktı.",
    "{assister} ortaladı, {scorer} savunmanın önüne geçip dokundu.",
  ],
  cross: [
    "{assister} ortaladı, {scorer} tek vuruşla bitirdi.",
    "{assister} çevirdi, {scorer} kafayla köşeyi buldu.",
    "{assister} iyi kesti, {scorer} topu ağlara yolladı.",
    "{assister} ortaladı, {scorer} savunmadan önce davrandı.",
  ],
  alone: [
    "{scorer} vurdu, top direğin dibinden girdi.",
    "{scorer} ayak içiyle köşeye bıraktı.",
    "{scorer} hiç düşünmeden vurdu ve top ağlarda.",
    "{scorer} topu kalecinin uzanamayacağı yere gönderdi.",
  ],
  aloneClose: [
    "{scorer} kaleciyle karşı karşıya kaldı ve soğukkanlı bitirdi.",
    "{scorer} kaleciyi de geçti ve topu ağlara bıraktı.",
  ],
  aloneOutside: [
    "{scorer} ceza sahası dışından vurdu, top köşeye gitti.",
    "{scorer} uzaktan denedi, kaleci yetişemedi.",
    "{scorer} uzaktan sert vurdu ve top ağlarda.",
    "{scorer} ceza sahasına girmeden vurdu ve attı.",
  ],
  freekick: [
    "{scorer} serbest vuruşta topu barajın üstünden köşeye gönderdi.",
    "{scorer} serbest vuruşu barajın yanından ağlara yolladı.",
    "{scorer} serbest vuruşta sert vurdu, kaleci topa yetişemedi.",
  ],
  penalty: [
    "{scorer} penaltıda kaleciyi ters köşeye yatırdı.",
    "{scorer} penaltıyı bekletmeden vurdu, top ağlarda.",
    "{scorer} penaltıda hata yapmadı.",
  ],
  penaltyCentral: ["{scorer} penaltıda ortaya sert vurdu, kaleci köşeye uçmuştu."],
} satisfies Record<string, Pool>;

/** Golün arkasından gelen cümle: skora ne yaptığına göre. */
const AFTERMATH: Record<GoalCtx["state"], Pool> = {
  opened: [
    "Skor açıldı: {runningHome}-{runningAway}.",
    "İlk gol geldi: {runningHome}-{runningAway}.",
  ],
  equalised: [
    "Skor eşitlendi: {runningHome}-{runningAway}.",
    "Beraberlik geldi: {runningHome}-{runningAway}.",
    "Maç yeniden başlıyor: {runningHome}-{runningAway}.",
    "{scoringClubName} maça tutundu: {runningHome}-{runningAway}.",
  ],
  ahead: [
    "{scoringClubName} öne geçti: {runningHome}-{runningAway}.",
    "Üstünlük {scoringClubName} tarafında: {runningHome}-{runningAway}.",
    "{scoringClubName} üstünlüğü aldı: {runningHome}-{runningAway}.",
  ],
  extended: [
    "Fark açıldı: {runningHome}-{runningAway}.",
    "{concedingClubName} için işler zorlaşıyor: {runningHome}-{runningAway}.",
    "{scoringClubName} rahatladı: {runningHome}-{runningAway}.",
    "Skor büyüyor: {runningHome}-{runningAway}.",
    "{scoringClubName} durmuyor: {runningHome}-{runningAway}.",
  ],
  consolation: [
    "Fark azaldı: {runningHome}-{runningAway}.",
    "{scoringClubName} umutlandı: {runningHome}-{runningAway}.",
    "{scoringClubName} pes etmedi: {runningHome}-{runningAway}.",
    "{scoringClubName} skoru yumuşattı: {runningHome}-{runningAway}.",
  ],
};

const LATE_GOAL: Pool = [
  "Karşılık vermek için çok az zaman var.",
  "Son dakikada gelen gol her şeyi değiştirdi.",
  "Rakip için çok geç gelen, ağır bir darbe.",
];

const DERBY_NOTE: Pool = [
  "Derbide bu golün ağırlığı başka.",
  "Tribün ayakta, derbi golü.",
  "Bu gol bu şehirde uzun süre konuşulur.",
];

// ─── Gollerin arası ─────────────────────────────────────────────────────

const SAVE = {
  any: [
    "{player} vurdu, {keeper} çeldi.",
    "{player} iyi vurdu ama {keeper} oradaydı.",
    "{player} köşeyi hedefledi, {keeper} uzandı ve kurtardı.",
    "{keeper} yerini iyi almıştı, {player} geçit bulamadı.",
    "{player} sert vurdu, {keeper} iki hamlede kontrol etti.",
    "{player} yerden vurdu, {keeper} yatarak kurtardı.",
    "{keeper} köşeye giden topu çıkardı, {player} başını tuttu.",
    "{keeper} refleksiyle kurtardı, {player} inanamadı.",
  ],
  outside: [
    "{player} ceza sahası dışından vurdu, {keeper} yumrukladı.",
    "{player} uzaktan denedi, {keeper} topu rahat aldı.",
    "{player} uzaktan sert vurdu, {keeper} parmak uçlarıyla çıkardı.",
    "{player} uzaktan şansını denedi, {keeper} hazırdı.",
    "{player} ceza sahası önünden vurdu, {keeper} topu tuttu.",
  ],
  inside: [
    "{player} ceza sahasında dönüp vurdu, {keeper} izin vermedi.",
    "{keeper} açıyı kapattı, {player} son vuruşta takıldı.",
    "{player} ceza sahası içinden vurdu, {keeper} ayağıyla çıkardı.",
    "{player} boşa çıktı ve vurdu, {keeper} topu durdurdu.",
  ],
  close: [
    "{player} yakın mesafeden vurdu, {keeper} gövdesiyle durdurdu.",
    "{player} kaleciyle karşı karşıya kaldı, {keeper} kazandı.",
  ],
  again: [
    "{player} bir kez daha denedi, {keeper} kalesini korudu.",
    "{player} bir kez daha vurdu, {keeper} topu bırakmadı.",
  ],
} satisfies Record<string, Pool>;

const MISS = {
  any: [
    "{player} vurdu, top auta çıktı.",
    "{player} kaleyi bulamadı.",
    "{player} denedi ama isabet ettiremedi.",
    "{player} acele etti, top dışarı gitti.",
    "{player} topa istediği gibi vuramadı.",
    "{player} köşeyi aradı, top dışarı kaçtı.",
    "{player} vuruşunu yaptı, top kaleyi tutmadı.",
    "{player} kötü vurdu, top auta gitti.",
  ],
  narrow: [
    "{player} vurdu, top az farkla dışarı çıktı.",
    "{player} vurdu, top direğin yanından geçti.",
    "{player} köşeyi zorladı, top kıl payı auta gitti.",
  ],
  outside: [
    "{player} uzaktan denedi, top auta gitti.",
    "{player} ceza sahası dışından vurdu, kaleyi tutturamadı.",
    "{player} uzaktan sert vurdu ama yönü bulamadı.",
    "{player} uzaktan şansını denedi, isabet yok.",
  ],
  inside: [
    "{player} ceza sahasında boş kaldı ama kaleyi bulamadı.",
    "{player} ceza sahası içinden vurdu, top yandan auta gitti.",
  ],
  big: [
    "Bu pozisyon {player} için biçilmiş kaftandı, top dışarı gitti.",
    "{player} büyük bir fırsatı kaçırdı.",
    "{player} golün eşiğinden döndü, top auta çıktı.",
  ],
  again: ["{player} bir kez daha denedi, kaleyi yine bulamadı."],
} satisfies Record<string, Pool>;

const BLOCKED = {
  any: [
    "{player} vurdu, savunma araya girdi.",
    "{player} şutunu çekti, top savunmadan döndü.",
    "{player} vurdu, savunma ayak koydu.",
    "{player} boşluğu buldu, müdahale son anda geldi.",
    "{player} vurdu, savunma kendini topun önüne attı.",
    "Savunma son anda yetişti, {player} kaleyi göremedi.",
  ],
  outside: [
    "{player} uzaktan vurdu, top savunmaya çarptı.",
    "{player} ceza sahası önünden denedi, savunma kapattı.",
  ],
  inside: [
    "{clubName} ceza sahasına girdi, {player} vurdu, top savunmadan döndü.",
    "{player} ceza sahasında vurdu, savunma izin vermedi.",
  ],
  again: ["{player} bir kez daha denedi, bu kez savunmaya takıldı."],
} satisfies Record<string, Pool>;

const WOODWORK: Pool = [
  "{player} vurdu, top direkten döndü.",
  "{player} kaleciyi geçti ama direği geçemedi.",
  "{player} direği dövdü, kaleci yalnız baktı.",
  "{player} vurdu, golü direk önledi.",
  "{player} topu direğe nişanladı.",
];

const CORNER = {
  any: [
    "{taker} korneri ortaladı, savunma uzaklaştırdı.",
    "{taker} köşe vuruşunu içeri kesti, top savunmadan döndü.",
    "{taker} kornerden ortaladı, ilk müdahale savunmadan geldi.",
    "{clubName} kornerde kalabalık geldi, savunma topu çıkardı.",
    "Korner sonuç vermedi, {clubName} geri yerleşti.",
    "{taker} kornerde arkadaşını aradı, savunma önce davrandı.",
    "{taker} köşeden ortaladı, savunma kafayla uzaklaştırdı.",
  ],
  again: [
    "Yeni bir korner. {clubName} baskıyı sürdürüyor.",
    "{clubName} bir korner daha kullandı, savunma yine dayandı.",
  ],
} satisfies Record<string, Pool>;

const DUEL: Pool = [
  "{player} sert girdi, hakem devam dedi.",
  "{player} topu kazandı ve oyunu yeniden kurdu.",
  "{player} ikili mücadeleden galip çıktı.",
  "{player} rakibinin ayağından topu aldı.",
  "{player} hava topunu kazandı.",
  "{player} araya girdi ve pası kesti.",
  "{player} omuz omuza mücadelede ayakta kaldı.",
  "{player} rakibini kenara sıkıştırdı ve topu geri aldı.",
  "{player} geri koştu ve atağı durdurdu.",
  "{player} baskı altında topu sakladı.",
];

const INJURY: Pool = [
  "{player} yerde kaldı, sağlık ekibi içeri girdi.",
  "{player} bacağını tutuyor, oyun durdu.",
  "{player} devam edemeyecek gibi görünüyor.",
];

const CARD = {
  foul: [
    "{player} geç müdahale etti, hakem sarı kartı gösterdi.",
    "{player} rakibini formasından çekti ve sarı kart gördü.",
    "{player} topa değil ayağa girdi, hakem sarıyı çıkardı.",
    "{player} kayarak girdi, topa yetişemedi ve sarı kart gördü.",
    "{player} rakibini düşürdü, hakem hemen kartına gitti.",
    "{player} rakibinin önünü kesti, karar sarı kart.",
    "{player} atağı faulle durdurdu ve sarı kart gördü.",
    "Hakem müdahaleyi sert buldu, {player} sarı kart gördü.",
  ],
  other: [
    "Hakem {player} ile konuştu ve sarıyı çıkardı.",
    "{player} itirazı uzatınca sarı kart gördü.",
    "{player} oyunu geciktirdi, hakem sarı kartını gösterdi.",
  ],
  second: [
    "İkinci sarıdan kırmızı. {player} oyundan atıldı.",
    "{player} kartlı olduğunu unuttu, ikinci sarı ve kırmızı.",
  ],
  red: [
    "Ağır bir müdahale, {player} doğrudan kırmızı kart gördü.",
    "Hakem tereddüt etmedi, {player} için oyun bitti.",
  ],
} satisfies Record<string, Pool>;

const PENALTY_SAVED: Pool = [
  "{player} penaltıyı kullandı, {keeper} doğru köşeyi buldu ve kurtardı.",
  "Penaltı kaçtı. {keeper} doğru köşeye uçtu, {player} atamadı.",
];
const PENALTY_WIDE: Pool = [
  "{player} penaltıda topu dışarı gönderdi.",
  "Penaltı kaçtı, {player} kaleyi bulamadı.",
];
const PENALTY_POST: Pool = ["{player} penaltıda direği dövdü."];

const VAR_OFFSIDE: Pool = [
  "{player} topu ağlara gönderdi ama VAR ofsayt dedi, gol iptal.",
  "Sevinç yarıda kaldı, {player} ofsayttaydı ve gol sayılmadı.",
];

/** Seri penaltılar: atış başına bir kısa cümle. */
const SPOT = {
  scored: [
    "{player} köşeyi buldu.",
    "{player} kaleciyi ters köşeye yatırdı.",
    "{player} sert vurdu ve attı.",
    "{player} beklemeden vurdu, top ağlarda.",
    "{player} hata yapmadı.",
    "{player} topu direğin dibine gönderdi.",
    "{player} soğukkanlı, top ağlarda.",
    "{player} kaleciyi bekledi ve attı.",
    "{player} topu ağlara yolladı.",
    "{player} köşeye bıraktı, kaleci diğer yana gitti.",
    "{player} vuruşunu iyi seçti, gol.",
    "{player} kendinden emin vurdu ve attı.",
    "{player} topu yan ağlara gönderdi.",
    "{player} baskıya aldırmadı, gol.",
  ],
  saved: [
    "{player} vurdu, {keeper} kurtardı.",
    "{keeper} doğru köşeye uçtu, {player} atamadı.",
    "{keeper} bekledi ve çeldi, {player} kaçırdı.",
    "{keeper} topa yetişti, {player} başını eğdi.",
    "{player} köşeyi denedi, {keeper} izin vermedi.",
  ],
  missed: [
    "{player} topu dışarı gönderdi.",
    "{player} kaleyi bulamadı, top auta gitti.",
    "{player} penaltıyı kaçırdı.",
    "{player} topa kötü vurdu, kaleyi bulamadı.",
  ],
} satisfies Record<string, Pool>;

// ─── Oyunun gidişi ──────────────────────────────────────────────────────
// Yalnız bir taraf gerçekten üstünken ya da maç gerçekten açıkken yazılır.

const ANALYSIS: Record<"dominant" | "tight" | "open", Pool> = {
  dominant: [
    "{clubName} oyunu eline aldı, rakip yarı sahadan çıkamıyor.",
    "Oyunu {clubName} yönetiyor, rakip geriye çekildi.",
    "{clubName} baskısı artıyor, pozisyonlar üst üste geliyor.",
  ],
  tight: [
    "İki takım da riske girmiyor, oyun orta sahada kilitlendi.",
    "Temkinli bir bölüm, iki takım da hata bekliyor.",
    "Pozisyon üretmek zorlaştı, alanlar kapandı.",
  ],
  open: [
    "Maç açıldı, iki takım da karşılıklı atağa çıkıyor.",
    "Oyun bir uçtan bir uca akıyor.",
    "Orta saha kolay geçiliyor, iki kale de tehlikede.",
  ],
};

type Board = { homeClubName: string; awayClubName: string; home: number; away: number };
const line = (b: Board) => `${b.homeClubName} ${b.home}-${b.away} ${b.awayClubName}`;

/** Bir maçın anlatıcısı: hangi kalıbı kullandığını maç boyunca unutmaz. */
export function createNarrator(rng: () => number) {
  const used = new Set<string>();

  /** Uygun havuzlardan henüz söylenmemiş bir cümle; hepsi söylendiyse baştan. */
  const say = (ctx: Record<string, unknown>, ...pools: Array<Pool | false>): string => {
    const all = pools.flatMap((p) => p || []);
    if (all.every((t) => used.has(t))) all.forEach((t) => used.delete(t));
    const left = all.filter((t) => !used.has(t));
    const template = left[Math.floor(rng() * left.length)];
    used.add(template);
    return template.replace(/\{(\w+)\}/g, (_, k: string) => String(ctx[k] ?? ""));
  };

  const finish = (c: GoalCtx): string => {
    if (c.origin === "penalty") return say(c, FINISH.penalty, c.central && FINISH.penaltyCentral);
    if (c.origin === "freekick") return say(c, FINISH.freekick);
    if (!c.assister) {
      return say(c, FINISH.alone, c.close && FINISH.aloneClose, c.outside && FINISH.aloneOutside);
    }
    if (c.origin === "corner") return say(c, FINISH.corner);
    if (c.origin === "cross") return say(c, FINISH.cross);
    return say(c, c.outside ? FINISH.assistedOutside : FINISH.assisted);
  };

  return {
    kickoff(ctx: {
      homeClubName: string;
      awayClubName: string;
      referee: string;
      strictness: number;
      derby: boolean;
      crowd: number;
    }): string {
      const refNote =
        ctx.strictness >= 4
          ? "Kartını erken çıkaran bir hakem."
          : ctx.strictness <= 2
            ? "Oyunu akıcı tutmayı seven bir hakem."
            : "Dengeli bir yönetim bekleniyor.";
      const atmosphere = ctx.derby
        ? "Derbi günü, tribünler çoktan doldu."
        : ctx.crowd >= 75
          ? "Tribünler dolu, zemin iyi durumda."
          : "Sakin bir başlangıç.";
      return `Maç başladı. ${ctx.homeClubName} sahasında ${ctx.awayClubName} ile karşı karşıya. Hakem ${ctx.referee}. ${refNote} ${atmosphere}`;
    },

    goal(c: GoalCtx): string {
      const late =
        (c.state === "ahead" || c.state === "equalised") &&
        ((c.minute >= 85 && c.minute <= 90) || c.minute >= 113);
      // Derbi notu maçta bir kez: her golde söylenirse ağırlığı kalmaz.
      const derby = c.derby && !DERBY_NOTE.some((t) => used.has(t)) && rng() < 0.45;
      const note = late ? say(c, LATE_GOAL) : derby ? say(c, DERBY_NOTE) : "";
      // Not varsa atağın girişi düşer: canlı altyazı üç satırı geçmesin.
      const open = note ? "" : say(c, c.fromKeeper ? BUILDUP_KEEPER : BUILDUP[c.origin]);
      return [open, finish(c), say(c, AFTERMATH[c.state]), note].filter(Boolean).join(" ");
    },

    save: (c: ShotView & { player: string; keeper: string }) =>
      say(c, SAVE.any, c.outside ? SAVE.outside : SAVE.inside, c.close && SAVE.close, c.again && SAVE.again),
    miss: (c: ShotView & { player: string; narrow: boolean }) =>
      say(
        c, c.big ? MISS.big : MISS.any, c.narrow && MISS.narrow,
        c.outside ? MISS.outside : MISS.inside, c.again && MISS.again,
      ),
    blocked: (c: ShotView & { player: string; clubName: string }) =>
      say(c, BLOCKED.any, c.outside ? BLOCKED.outside : BLOCKED.inside, c.again && BLOCKED.again),
    woodwork: (c: { player: string }) => say(c, WOODWORK),
    offside: (c: { player: string }) => say(c, VAR_OFFSIDE),
    penaltySaved: (c: { player: string; keeper: string }) => say(c, PENALTY_SAVED),
    penaltyMissed: (c: { player: string; post: boolean }) => say(c, c.post ? PENALTY_POST : PENALTY_WIDE),
    spot: (c: { player: string; keeper: string; result: keyof typeof SPOT }) => say(c, SPOT[c.result]),

    corner: (c: { taker: string; clubName: string; again: boolean }) =>
      say(c, CORNER.any, c.again && CORNER.again),
    duel: (c: { player: string }) => say(c, DUEL),
    injury: (c: { player: string; name: string; days: number }) =>
      `${say(c, INJURY)} İlk teşhis ${c.name}, yaklaşık ${c.days} gün yok.`,
    /** `foul`: penaltı ya da serbest vuruş doğuran müdahale; itiraz cümlesi oraya uymaz. */
    card: (c: { player: string; kind: "yellow" | "second" | "red"; foul: boolean }) =>
      c.kind === "yellow" ? say(c, CARD.foul, !c.foul && CARD.other) : say(c, CARD[c.kind]),
    analysis: (c: { mood: keyof typeof ANALYSIS; clubName: string }) => say(c, ANALYSIS[c.mood]),

    halfTime: (b: Board & { shotsHome: number; shotsAway: number }) =>
      `Devre arası. ${line(b)}. Şutlar ${b.shotsHome}-${b.shotsAway}.`,
    /** 90, 105 ve 120: uzatmaya giden kupa maçının araları. */
    extraTime: (minute: 90 | 105 | 120, b: Board) =>
      minute === 90
        ? `Doksan dakika yetmedi, uzatmaya gidiliyor. ${line(b)}.`
        : minute === 105
          ? `Uzatmanın ilk yarısı bitti. ${line(b)}.`
          : `Uzatma da yetmedi, turu penaltılar belirleyecek. ${line(b)}.`,
    fullTime(b: Board & { shootout?: { home: number; away: number } }): string {
      if (b.shootout) {
        const { home, away } = b.shootout;
        const winner = home > away ? b.homeClubName : b.awayClubName;
        return `Maç bitti. ${line(b)}. Penaltılarda ${winner} ${Math.max(home, away)}-${Math.min(home, away)} kazandı.`;
      }
      const verdict =
        b.home === b.away
          ? "Puanlar paylaşıldı."
          : Math.abs(b.home - b.away) >= 3
            ? "Tek taraflı bir maçtı."
            : "Kazanan farkı korumayı bildi.";
      return `Maç bitti. ${line(b)}. ${verdict}`;
    },
  };
}
