import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, cupFixtures } from "@/lib/schema";
import { formatInZone } from "@/lib/match-time";
import type { LeagueContext } from "@/lib/session";

export type CupTie = {
  id: string;
  round: number;
  slot: number;
  homeId: string | null;
  awayId: string | null;
  homeName: string | null;
  awayName: string | null;
  homeShort: string | null;
  awayShort: string | null;
  homeColor: string | null;
  awayColor: string | null;
  homeColor2: string | null;
  awayColor2: string | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerId: string | null;
  status: string;
  scheduledAtMs: number;
  /** Kick-off day in the league's own time zone, e.g. "12 Şubat". */
  dateLabel: string;
};

export async function loadCupBracket(
  ctx: LeagueContext,
): Promise<{ ties: CupTie[]; season: number; matchTime: string }> {
  const { league } = ctx;
  const [rows, cs] = await Promise.all([
    db
      .select()
      .from(cupFixtures)
      .where(
        and(
          eq(cupFixtures.leagueId, league.id),
          eq(cupFixtures.seasonNumber, league.seasonNumber),
        ),
      )
      .orderBy(asc(cupFixtures.round), asc(cupFixtures.slot)),
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        shortName: clubs.shortName,
        color: clubs.color,
        color2: clubs.color2,
      })
      .from(clubs)
      .where(eq(clubs.leagueId, league.id)),
  ]);
  const byId = new Map(cs.map((c) => [c.id, c]));

  const ties: CupTie[] = rows.map((r) => {
    const home = r.homeClubId ? byId.get(r.homeClubId) ?? null : null;
    const away = r.awayClubId ? byId.get(r.awayClubId) ?? null : null;
    return {
      id: r.id,
      round: r.round,
      slot: r.slot,
      homeId: r.homeClubId,
      awayId: r.awayClubId,
      homeName: home?.name ?? null,
      awayName: away?.name ?? null,
      homeShort: home?.shortName ?? null,
      awayShort: away?.shortName ?? null,
      homeColor: home?.color ?? null,
      awayColor: away?.color ?? null,
      homeColor2: home?.color2 ?? null,
      awayColor2: away?.color2 ?? null,
      homeScore: r.homeScore,
      awayScore: r.awayScore,
      winnerId: r.winnerClubId,
      status: r.status,
      scheduledAtMs: new Date(r.scheduledAt).getTime(),
      dateLabel: formatInZone(new Date(r.scheduledAt), league.timeZone, { day: "numeric", month: "long" }),
    };
  });

  return { ties, season: league.seasonNumber, matchTime: league.matchTime };
}
