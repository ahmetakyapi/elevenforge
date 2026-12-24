/**
 * Sezonun fikstürü. Yeni lig, sezon geçişi ve betikler aynı takvimi buradan
 * çeker.
 */
import { matchKickoff } from "@/lib/match-time";
import type { Club, League, fixtures } from "@/lib/schema";

type Pairing = { home: string; away: string };

/**
 * Çift devreli lig: herkes herkesle iki kez, biri evinde biri deplasmanda.
 *
 * İkinci devre birincinin aynasıdır, bu yüzden iç saha sayıları her zaman eşit
 * çıkar. Tek devreli eski takvimde dört kulüp her sezon evinde altı, deplasmanda
 * dokuz maç oynuyordu.
 */
export function roundRobin(teamIds: string[]): Pairing[][] {
  const teams = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, "BYE"];
  const first: Pairing[][] = [];
  let order = teams;
  for (let r = 0; r < teams.length - 1; r++) {
    const round: Pairing[] = [];
    for (let i = 0; i < teams.length / 2; i++) {
      const [a, b] = [order[i], order[order.length - 1 - i]];
      if (a === "BYE" || b === "BYE") continue;
      // Ev sahibi hem haftaya hem sıraya göre değişir: kimse art arda uzun
      // süre deplasmanda kalmaz.
      round.push((r + i) % 2 === 0 ? { home: a, away: b } : { home: b, away: a });
    }
    first.push(round);
    const [fixed, ...rest] = order;
    order = [fixed, rest[rest.length - 1], ...rest.slice(0, -1)];
  }
  return [...first, ...first.map((round) => round.map(({ home, away }) => ({ home: away, away: home })))];
}

/**
 * İki ligin sezon maçları: aynı günlerde, ligin kendi saatinde, günde bir hafta.
 * `firstDay` ilk haftanın `from` gününden kaç gün sonra oynanacağıdır.
 */
export function seasonFixtures(input: {
  league: Pick<League, "id" | "matchTime" | "timeZone">;
  seasonNumber: number;
  clubs: Array<Pick<Club, "id" | "city" | "division">>;
  from: Date;
  firstDay: number;
}): Array<typeof fixtures.$inferInsert> {
  const { league, seasonNumber, clubs, from, firstDay } = input;
  const cityOf = new Map(clubs.map((c) => [c.id, c.city]));
  return [1, 2].flatMap((division) => {
    // Kura her sezon yeniden çekilir, yoksa ilk hafta hep aynı eşleşme olurdu.
    const ids = clubs
      .filter((c) => c.division === division)
      .map((c) => ({ id: c.id, at: Math.random() }))
      .sort((a, b) => a.at - b.at)
      .map((c) => c.id);
    if (ids.length < 2) return [];
    return roundRobin(ids).flatMap((round, i) => {
      const scheduledAt = matchKickoff(from, firstDay + i, league.matchTime, league.timeZone);
      return round.map(({ home, away }) => ({
        leagueId: league.id,
        seasonNumber,
        division,
        weekNumber: i + 1,
        homeClubId: home,
        awayClubId: away,
        venue: `${cityOf.get(home)} Arena`,
        scheduledAt,
        status: "scheduled" as const,
      }));
    });
  });
}
