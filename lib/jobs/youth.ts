/**
 * Altyapı: emekli olanların yerine gelen gençler.
 *
 * Her kulüpten 1-2 genç A takıma çıkar, tesisi 4. seviyeye ulaşan bir fazla
 * çıkarır. Tesis yalnız sayıyı değil tavanı da yükseltir. Ligin havuzuna da
 * kulüpsüz gençler gelir, eksik kalan mevkiler tamamlanır: bir kulüp yaz sonunda
 * kalecisiz ya da on dört kişi kalmaz.
 */
import { randomUUID } from "node:crypto";
import { freshName, generatePlayer, type Rating } from "@/lib/player-gen";
import type { players } from "@/lib/schema";
import type { Position } from "@/types";

type NewPlayer = typeof players.$inferInsert & { id: string };
type SquadMember = { position: Position; jerseyNumber: number | null };

const POSITIONS: readonly Position[] = ["GK", "DEF", "MID", "FWD"];
/** Bir sezona bundan azıyla girilmez. */
const LEAST: Record<Position, number> = { GK: 2, DEF: 4, MID: 4, FWD: 2 };
const SHAPE: Record<Position, number> = { GK: 2, DEF: 6, MID: 7, FWD: 5 };
const MIN_SQUAD = 16;

/**
 * Altyapıdan çıkanın gücü ve tavanı. Tesis ikisini de yükseltir: birinci seviye
 * on altı gençten birini, beşinci seviye yedi gençten birini yıldız adayı yapar.
 */
function rateProspect(level: number, r: () => number): Rating {
  const overall = 48 + Math.floor(r() * 14) + (level - 3);
  const gem = r() < 0.04 + level * 0.02;
  const room = gem ? 20 + Math.floor(r() * 14) : 6 + Math.floor(r() * 12);
  return { overall, potential: Math.min(92, overall + room) };
}

function rollPosition(r: () => number): Position {
  const n = r();
  return n < 0.12 ? "GK" : n < 0.42 ? "DEF" : n < 0.75 ? "MID" : "FWD";
}

export function seasonIntake(input: {
  leagueId: string;
  clubs: Array<{ id: string; trainingLevel: number }>;
  /** Emekliler çıktıktan sonra kulüpte kalanlar. */
  squads: Map<string, SquadMember[]>;
  /** Ligde kullanılan adlar; yeni gelenler eklenir. */
  taken: Set<string>;
  rng?: () => number;
}): { rows: NewPlayer[]; academy: number } {
  const { leagueId, clubs, squads, taken } = input;
  const r = input.rng ?? Math.random;

  const prospect = (
    clubId: string | null,
    position: Position,
    level: number,
    jerseyNumber: number | null,
  ): NewPlayer => {
    const { name, nat } = freshName(taken, r, 0.85);
    const { secondaryRoles, ...p } = generatePlayer({
      name,
      nationality: nat,
      position,
      age: 16 + Math.floor(r() * 4),
      quality: rateProspect(level, r),
      rng: r,
    });
    return {
      ...p,
      id: randomUUID(),
      leagueId,
      clubId,
      jerseyNumber,
      secondaryRoles: JSON.stringify(secondaryRoles),
      fitness: 95,
      morale: 4,
    };
  };

  const rows: NewPlayer[] = [];
  for (const club of clubs) {
    const squad = squads.get(club.id) ?? [];
    const have = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    for (const p of squad) have[p.position]++;
    let size = squad.length;
    const shirts = new Set(squad.map((p) => p.jerseyNumber));
    const join = (position: Position) => {
      let shirt = 1;
      while (shirts.has(shirt)) shirt++;
      shirts.add(shirt);
      have[position]++;
      size++;
      rows.push(prospect(club.id, position, club.trainingLevel, shirt));
    };

    const graduates = 1 + Math.floor(r() * 2) + (club.trainingLevel >= 4 ? 1 : 0);
    // Önce eksik mevki: iki kalecisi olmayan kulübün genci kaleci olur.
    const short = () => POSITIONS.find((pos) => have[pos] < LEAST[pos]);
    for (let i = 0; i < graduates; i++) join(short() ?? rollPosition(r));
    for (let gap = short(); gap; gap = short()) join(gap);
    while (size < MIN_SQUAD) {
      join(POSITIONS.reduce((a, b) => (SHAPE[b] - have[b] > SHAPE[a] - have[a] ? b : a)));
    }
  }
  const academy = rows.length;

  const unattached = 10 + Math.floor(r() * 6);
  for (let i = 0; i < unattached; i++) rows.push(prospect(null, rollPosition(r), 1, null));
  return { rows, academy };
}
