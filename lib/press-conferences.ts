/**
 * Basın toplantıları. Soru haftanın durumuna göre seçilir: derbi yoksa derbi,
 * iyi gidişte "puan kayıpları" sorulmaz. Uygun soru yoksa o hafta toplantı olmaz.
 *
 * İddialı cevap bir bahistir: sıradaki maç kazanılırsa saygınlık artar,
 * kaybedilirse saygınlık ve moral düşer (`claim`, lib/jobs/match-day.ts işler).
 */
import { hashId } from "@/lib/rng";

export type PressAnswer = {
  code: string;
  text: string;
  /** Kadronun moraline hemen etkisi. */
  morale: -1 | 0 | 1;
  /** Sonucu sıradaki maça bağlı söz. */
  claim?: true;
};

export type PressFacts = {
  /** Sıradaki maç aynı şehrin iki takımı arasında. */
  derby: boolean;
  /** Oynanmış hafta sayısı. */
  week: number;
  weeksLeft: number;
  rank: number;
  clubs: number;
  /** Son üç maçta alınan puan; üç maç oynanmadıysa null. */
  lastThree: number | null;
  /** Rakibin tablodaki sırası. */
  rivalRank: number | null;
  /** Bir oyuncu için bekleyen teklif var. */
  offers: boolean;
  injured: number;
};

export type PressPrompt = {
  code: string;
  question: string;
  /** Verilmezse her hafta sorulabilir. */
  when?: (f: PressFacts) => boolean;
  answers: PressAnswer[];
};

export const PROMPTS: PressPrompt[] = [
  {
    code: "rival-derby",
    question: "Bu hafta derbi var. Ne diyorsun?",
    when: (f) => f.derby,
    answers: [
      { code: "humble", text: "Rakibe saygımız var, biz de hazırız.", morale: 0 },
      { code: "fire", text: "Bu derbi bizim.", morale: 1, claim: true },
      { code: "deflect", text: "Cevabı sahada vereceğiz.", morale: 0 },
    ],
  },
  {
    code: "young-talent",
    question: "Oyuncularından birine teklif geldiği konuşuluyor. Satar mısın?",
    when: (f) => f.offers,
    answers: [
      { code: "support", text: "Bu takımı dağıtmaya niyetim yok.", morale: 1 },
      { code: "open", text: "Doğru teklif gelirse herkes satılır.", morale: -1 },
      { code: "spotlight", text: "Kulüpler arasında konuşulur, basında değil.", morale: 0 },
    ],
  },
  {
    code: "bad-form",
    question: "Son üç maçta puanlar kaçtı. Sebebi ne?",
    when: (f) => f.lastThree !== null && f.lastThree <= 2,
    answers: [
      { code: "blame-self", text: "Sorumluluk benim, düzelteceğim.", morale: 1, claim: true },
      { code: "blame-luck", text: "Oyunumuz iyi, sonuç gelecek.", morale: 0 },
      { code: "blame-players", text: "Bazı oyuncular beklentinin altında.", morale: -1 },
    ],
  },
  {
    code: "title-talk",
    question: "Zirve yarışındasın. Hedefini söyler misin?",
    when: (f) => f.week >= 8 && f.rank <= 3,
    answers: [
      { code: "promise", text: "Şampiyon olacağız.", morale: 1, claim: true },
      { code: "step", text: "Maç maç bakıyoruz.", morale: 0 },
      { code: "hide", text: "Şampiyonluk bizim işimiz değil.", morale: -1 },
    ],
  },
  {
    code: "good-run",
    question: "Üç maçtır kaybetmiyorsun. Bu seri nereye gider?",
    when: (f) => f.lastThree !== null && f.lastThree >= 7,
    answers: [
      { code: "praise", text: "Bütün övgü oyuncuların.", morale: 1 },
      { code: "more", text: "Bu hafta da sürecek.", morale: 0, claim: true },
      { code: "calm", text: "Seri değil, sıradaki maç önemli.", morale: 0 },
    ],
  },
  {
    code: "leader-visit",
    question: "Rakip ligin zirvesinde. Puan alabilir misin?",
    when: (f) => f.week >= 4 && f.rivalRank === 1,
    answers: [
      { code: "win", text: "Onları yeneceğiz.", morale: 1, claim: true },
      { code: "respect", text: "Zor maç, elimizden geleni yaparız.", morale: 0 },
      { code: "damage", text: "Bir puan bize yeter.", morale: -1 },
    ],
  },
  {
    code: "drop-zone",
    question: "Tablonun dibindesin. Taraftar endişeli, ne dersin?",
    when: (f) => f.week >= 6 && f.rank > f.clubs - 4,
    answers: [
      { code: "trust", text: "Bu takıma güveniyorum.", morale: 1 },
      { code: "fight", text: "Çıkış bu hafta başlıyor.", morale: 0, claim: true },
      { code: "honest", text: "Kadromuz yetmiyor.", morale: -1 },
    ],
  },
  {
    code: "injury-list",
    question: "Sakat sayın arttı. Kadro bunu kaldırır mı?",
    when: (f) => f.injured >= 3,
    answers: [
      { code: "chance", text: "Yedekler için büyük fırsat.", morale: 1 },
      { code: "manage", text: "Herkesin yükünü ayarlıyoruz.", morale: 0 },
      { code: "worry", text: "İşimiz çok zor.", morale: -1 },
    ],
  },
  {
    code: "season-start",
    question: "Yeni sezon başlıyor. Hazır mısın?",
    when: (f) => f.week === 0,
    answers: [
      { code: "bold", text: "İlk maçı kazanıp başlayacağız.", morale: 1, claim: true },
      { code: "work", text: "Çalışıyoruz, gerisini göreceğiz.", morale: 0 },
      { code: "time", text: "Bu kadroya zaman gerek.", morale: -1 },
    ],
  },
  {
    code: "final-stretch",
    question: "Ligin bitmesine az kaldı. Kalan haftalarda ne beklemeliyiz?",
    when: (f) => f.weeksLeft <= 5,
    answers: [
      { code: "finish", text: "Sezonu güçlü bitireceğiz.", morale: 0, claim: true },
      { code: "proud", text: "Oyuncularımla gurur duyuyorum.", morale: 1 },
      { code: "next", text: "Aklımız gelecek sezonda.", morale: -1 },
    ],
  },
  {
    code: "young-minutes",
    question: "Gençlere daha çok süre verecek misin?",
    answers: [
      { code: "yes", text: "Hak eden oynar, yaşına bakmam.", morale: 1 },
      { code: "wait", text: "Sıraları gelecek.", morale: 0 },
      { code: "no", text: "Bu lig tecrübe istiyor.", morale: -1 },
    ],
  },
  {
    code: "play-style",
    question: "Takımın oyununu beğeniyor musun?",
    when: (f) => f.week >= 3,
    answers: [
      { code: "like", text: "Oyuncularım istediğimi yapıyor.", morale: 1 },
      { code: "work", text: "Üstüne koyacağız.", morale: 0 },
      { code: "dislike", text: "Hayır, çok hata yapıyoruz.", morale: -1 },
    ],
  },
];

export const promptByCode = (code: string): PressPrompt | undefined =>
  PROMPTS.find((p) => p.code === code);

/** Genel soruların sorulduğu haftaların payı: her hafta mikrofon uzatılmaz. */
const QUIET_WEEKS = 3;

/** Haftanın sorusu. Aynı kulüp, aynı hafta hep aynı soruyu alır. */
export function pickPromptFor(
  key: { clubId: string; season: number; week: number },
  facts: PressFacts,
): PressPrompt | null {
  const seed = hashId(`${key.clubId}-${key.week}-${key.season}`);
  const fitting = PROMPTS.filter((p) => p.when?.(facts));
  const general = PROMPTS.filter((p) => !p.when);
  if (fitting.length > 0) return fitting[seed % fitting.length];
  return seed % QUIET_WEEKS === 0 ? general[(seed >>> 8) % general.length] : null;
}

/** Cevabın altında yazan etki. */
export function effectOf(a: PressAnswer): string {
  const mood = a.morale > 0 ? "Moral artar" : a.morale < 0 ? "Moral düşer" : "";
  const bet = "Sıradaki maçı kazanırsan prestij artar, kaybedersen prestij ve moral düşer";
  if (!a.claim) return mood ? `${mood}.` : "Bir şey değişmez.";
  return mood ? `${mood}. ${bet}.` : `${bet}.`;
}
