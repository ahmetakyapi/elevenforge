/**
 * Kulüp satırlarından bir maçı kurar ve oynatır.
 *
 * Lig haftası ile kupa turu aynı kaydı okumalı: menajerin kadrosu, taktiği,
 * değişiklik planı, sağlık ekibi, tesisi. İki yerde ayrı ayrı toplanırken
 * birinde unutulan alan (kupada kadro dizilişi gibi) sessizce yok sayılıyordu.
 */
import { slotsOf } from "@/lib/formations";
import { parseLineup, resolveLineup } from "@/lib/lineup";
import type { Club, DBPlayer } from "@/lib/schema";
import { physioTier } from "@/lib/staff";
import { parseSubPlan } from "@/lib/sub-plan";
import { tacticsFrom } from "@/lib/tactics";
import { simulateMatch, type MatchResult } from "./match";

/** Oyuncuları kulüplerine göre ayırır. */
export function squadsOf(players: DBPlayer[]): Map<string, DBPlayer[]> {
  const squads = new Map<string, DBPlayer[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    const squad = squads.get(p.clubId);
    if (squad) squad.push(p);
    else squads.set(p.clubId, [p]);
  }
  return squads;
}

export function playFixture(input: {
  home: Club;
  away: Club;
  squads: Map<string, DBPlayer[]>;
  seed: number;
  now: Date;
  knockout?: boolean;
}): MatchResult {
  const { home, away, squads, seed, now, knockout } = input;
  return simulateMatch({
    homeClubId: home.id,
    awayClubId: away.id,
    homeClubName: home.name,
    awayClubName: away.name,
    homeSquad: squads.get(home.id) ?? [],
    awaySquad: squads.get(away.id) ?? [],
    homeTactics: tacticsFrom(home),
    awayTactics: tacticsFrom(away),
    homeCity: home.city,
    awayCity: away.city,
    homeStadiumLevel: home.stadiumLevel,
    homePrestige: home.prestige,
    homePhysioTier: physioTier(home.staffJson),
    awayPhysioTier: physioTier(away.staffJson),
    homeSubPlan: parseSubPlan(home.subPlanJson),
    awaySubPlan: parseSubPlan(away.subPlanJson),
    homeLineup: parseLineup(home.lineupJson),
    awayLineup: parseLineup(away.lineupJson),
    knockout,
    seed,
    now,
  });
}

/**
 * Sahaya kimin çıktığının kaydı. Kadro satırları sonuç yazılınca değişir
 * (kondisyon, moral, kart); bu kayıt olmadan maç sayfası on biri tahmin eder.
 */
export function teamSheets(input: {
  home: Club;
  away: Club;
  squads: Map<string, DBPlayer[]>;
  now: Date;
}): string {
  const line = (p: DBPlayer) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    pos: p.position,
    ovr: p.overall,
    num: p.jerseyNumber,
  });
  const side = (club: Club) => {
    const { formation, passingStyle: passing, ...dials } = tacticsFrom(club);
    const sheet = resolveLineup(
      input.squads.get(club.id) ?? [],
      formation,
      parseLineup(club.lineupJson),
      input.now,
    );
    return {
      formation,
      tactics: { ...dials, passing },
      // Herkes durduğu yerle birlikte: saha, kâğıttaki mevkiden değil
      // o günkü dizilişten çizilir.
      eleven: slotsOf(formation).flatMap((slot, i) => {
        const p = sheet.slots[i];
        return p ? [{ ...line(p), at: slot.r, x: slot.x, y: slot.y }] : [];
      }),
      bench: sheet.bench.map(line),
    };
  };
  const home = side(input.home);
  const away = side(input.away);
  return JSON.stringify({
    home: home.eleven,
    away: away.eleven,
    homeBench: home.bench,
    awayBench: away.bench,
    homeFormation: home.formation,
    awayFormation: away.formation,
    homeTactics: home.tactics,
    awayTactics: away.tactics,
  });
}
