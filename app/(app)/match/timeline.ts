/**
 * Canlı oynatmanın sırası: kayıttaki hangi anlar, hangi cümleyle, ne kadar.
 *
 * Kayıt maçın tamamıdır, canlı oynatma onun özeti: bütün goller, penaltılar ve
 * en tehlikeli on iki atak. Gerisi ve ağırlığı 0 olanlar (ikili mücadele,
 * yorum, sıradan korner) yalnız Anlatım'da durur, aynı takımın art arda
 * değişiklikleri tek beklemede geçer.
 */
import type { MatchEvent } from "@/lib/engine/match";
import type { MatchReplayData } from "@/lib/queries/match";
import { isRedCard } from "./event-icon";
import { onTick } from "./motion";

type Match = NonNullable<MatchReplayData>;

export type Beat = {
  /** Kayıttaki olay; değişikliklerde birden çok. */
  events: MatchEvent[];
  /** Bu anın yazısıyla birlikte anlatımda kaç satır görünür. */
  upTo: number;
  /** Top yoldayken yazan kısa cümle. */
  lead: string;
  /** İptal edilen golde karardan önce beklenir; öteki anlarda yok. */
  review?: { text: string; ms: number };
  /** Sonuç cümlesi ve ekranda kaldığı süre (ms, 1x). */
  text: string;
  hold: number;
};

/** Eski maçların kaydındaki uzun tireler; yeni anlatımda yok. */
export const tidy = (text: string) => text.replace(/(\d)\s*—\s*(\d)/g, "$1-$2").replace(/\s+—\s+/g, ", ");

const ATTACKS = 12;
/** Yazının en az kalacağı süre, anın ağırlığına göre. */
const FLOOR_MS = [900, 1000, 1500, 2800];
const HALF_TIME_MS = 3600;
const RED_CARD_MS = 2800;
const REVIEW = { text: "Gol. Hakem pozisyona bakıyor.", ms: 1800 };
const COUNT = ["", "bir", "iki", "üç", "dört", "beş", "altı"];

export function beatsOf(match: Match): Beat[] {
  const { events } = match;
  const attacks = events.filter(isAttack);
  const dull = new Set(attacks.sort((a, b) => dangerOf(b) - dangerOf(a)).slice(ATTACKS));
  const beats: Beat[] = [];
  events.forEach((e, i) => {
    if (e.weight === 0 || dull.has(e)) return;
    const last = beats.at(-1);
    const first = last?.events[0];
    if (e.type === "sub" && first?.type === "sub" && first.side === e.side && e.minute - first.minute <= 2) {
      last!.events.push(e);
      last!.upTo = i + 1;
      return;
    }
    beats.push({
      events: [e], upTo: i + 1, lead: leadOf(match, e, i), text: "", hold: 0,
      review: e.type === "var" ? REVIEW : undefined,
    });
  });
  for (const beat of beats) {
    beat.text = textOf(match, beat.events);
    beat.hold = holdOf(beat);
  }
  return beats;
}

/** Özete girmek için yarışan ataklar; gol, iptal edilen gol ve penaltı her zaman girer. */
const isAttack = (e: MatchEvent) => ["save", "miss", "chance"].includes(e.type) && e.origin !== "penalty";
/** Direk ve net fırsat önce gelir, sonra gol beklentisi. */
const dangerOf = (e: MatchEvent) => (e.weight ?? 1) + (e.xg ?? 0);

/** Okunacak kadar kalır: saniyede yaklaşık otuz harf, artı göz yazıya insin diye 600 ms. */
function holdOf({ events: [e], text }: Beat): number {
  if (e.type === "half") return HALF_TIME_MS;
  const floor = isRedCard(e) ? RED_CARD_MS : (FLOOR_MS[e.weight ?? 1] ?? 1000);
  return onTick(Math.max(floor, 600 + 30 * text.length));
}

const clubOf = (m: Match, e: MatchEvent) => (e.side === "home" ? m.homeClubName : m.awayClubName);

/** Atak yoldayken söylenen: nasıl geldiği söylenir, nasıl biteceği söylenmez. */
function leadOf(m: Match, e: MatchEvent, i: number): string {
  const club = clubOf(m, e);
  const player = m.names[e.scorerId ?? e.playerId ?? ""] ?? club;
  if (e.type === "card") return "Hakem düdüğü çaldı…";
  if (e.type === "injury") return "Oyun durdu…";
  if (e.type === "spot") return `Topun başında ${player}.`;
  if (e.type === "corner") return `${club} korner kazandı…`;
  switch (e.origin) {
    case "counter": return `${club} kontraya çıktı…`;
    case "corner": return `${club} korneri kullanıyor…`;
    case "cross": return `${club} kanattan geliyor…`;
    case "long": return `${club} uzun oynadı…`;
    case "solo": return `${player} topla gidiyor…`;
    case "freekick": return `Serbest vuruş. Topun başında ${player}.`;
    case "penalty": return `Penaltı. Topun başında ${player}.`;
    default: return i % 2 ? `${club} atakta…` : `${club} geliyor…`;
  }
}

function textOf(m: Match, events: MatchEvent[]): string {
  const [e] = events;
  const referee = m.stats.refereeName;
  if (e.type === "start" && referee && referee !== "—") return `Maç başladı. Hakem ${referee}.`;
  if (events.length > 1) {
    const names = events.map((x) => m.names[x.inId ?? ""]?.split(" ").at(-1)).filter(Boolean);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}` : names[0];
    return `${clubOf(m, e)} ${COUNT[events.length] ?? events.length} değişiklik yaptı: ${list} oyuna girdi.`;
  }
  return tidy(e.text).replace(/^Değişiklik: /, "");
}
