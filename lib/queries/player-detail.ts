import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { secondaryRolesOf } from "@/lib/formations";
import {
  clubs,
  players,
  transferHistory,
} from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";

export type PlayerDetail = {
  id: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  role: string;
  secondaryRoles: string[];
  jerseyNumber: number | null;
  age: number;
  nationality: string;
  overall: number;
  potential: number;
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
  physical: number;
  goalkeeping: number;
  fitness: number;
  morale: number;
  status: string;
  marketValueEur: number;
  goalsSeason: number;
  assistsSeason: number;
  yellowCardsSeason: number;
  redCardsSeason: number;
  recentForm: number[];
  clubId: string | null;
  clubName: string | null;
  clubColor: string | null;
  clubColor2: string | null;
  clubShort: string | null;
  history: Array<{
    fromClubName: string | null;
    toClubName: string;
    priceEur: number;
    completedAtMs: number;
  }>;
};

export async function loadPlayerDetail(
  ctx: LeagueContext,
  playerId: string,
): Promise<PlayerDetail | null> {
  const [[p], transferRows, clubRows] = await Promise.all([
    db
      .select()
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.leagueId, ctx.league.id)))
      .limit(1),
    db
      .select()
      .from(transferHistory)
      .where(eq(transferHistory.playerId, playerId))
      .orderBy(desc(transferHistory.completedAt))
      .limit(10),
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        shortName: clubs.shortName,
        color: clubs.color,
        color2: clubs.color2,
      })
      .from(clubs)
      .where(eq(clubs.leagueId, ctx.league.id)),
  ]);
  if (!p) return null;
  const club = clubRows.find((c) => c.id === p.clubId);
  const clubNameMap = new Map(clubRows.map((c) => [c.id, c.name]));

  let recentForm: number[] = [];
  try {
    const parsed = JSON.parse(p.lastRatings);
    if (Array.isArray(parsed)) recentForm = parsed.slice(-5);
  } catch {}

  return {
    id: p.id,
    name: p.name,
    position: p.position,
    role: p.role,
    secondaryRoles: secondaryRolesOf(p),
    jerseyNumber: p.jerseyNumber,
    age: p.age,
    nationality: p.nationality,
    overall: p.overall,
    potential: p.potential,
    pace: p.pace,
    shooting: p.shooting,
    passing: p.passing,
    defending: p.defending,
    physical: p.physical,
    goalkeeping: p.goalkeeping,
    fitness: p.fitness,
    morale: p.morale,
    status: p.status,
    marketValueEur: Math.round(Number(p.marketValueCents) / 100),
    goalsSeason: p.goalsSeason,
    assistsSeason: p.assistsSeason,
    yellowCardsSeason: p.yellowCardsSeason,
    redCardsSeason: p.redCardsSeason,
    recentForm,
    clubId: club?.id ?? null,
    clubName: club?.name ?? null,
    clubColor: club?.color ?? null,
    clubColor2: club?.color2 ?? null,
    clubShort: club?.shortName ?? null,
    history: transferRows.map((t) => ({
      fromClubName: t.fromClubId ? clubNameMap.get(t.fromClubId) ?? null : null,
      toClubName: clubNameMap.get(t.toClubId) ?? "?",
      priceEur: Math.round(Number(t.priceCents) / 100),
      completedAtMs: new Date(t.completedAt).getTime(),
    })),
  };
}
