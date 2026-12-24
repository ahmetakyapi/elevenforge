import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { players } from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";
import type { Player } from "@/types";

/**
 * Load user's squad and adapt to the mock-shape `Player` type used by
 * squad-ui.tsx (so the existing UI works without refactoring every prop).
 */
/** Sakatın döneceği gün, cezalının bekleyeceği maç. */
function outFor(p: { status: string; injuryUntil: Date | null; suspensionMatchesLeft: number }): string | undefined {
  if (p.status === "suspended") return `${Math.max(1, p.suspensionMatchesLeft)} maç`;
  if (p.status !== "injured" || !p.injuryUntil) return undefined;
  const days = Math.ceil((new Date(p.injuryUntil).getTime() - Date.now()) / 86_400_000);
  return days > 0 ? `${days} gün` : "bugün döner";
}

export async function loadSquad(ctx: LeagueContext): Promise<Player[]> {
  const rows = await db
    .select()
    .from(players)
    .where(eq(players.clubId, ctx.club.id));

  return rows.map((p) => {
    let form: number[] = [];
    try {
      const parsed = JSON.parse(p.lastRatings);
      if (Array.isArray(parsed)) form = parsed;
    } catch {}
    let secondaryRoles: string[] = [];
    try {
      const parsed = JSON.parse(p.secondaryRoles);
      if (Array.isArray(parsed)) secondaryRoles = parsed;
    } catch {}
    return {
      id: p.id,
      n: p.name,
      pos: p.position,
      role: p.role,
      secondaryRoles,
      num: p.jerseyNumber ?? undefined,
      age: p.age,
      ovr: p.overall,
      pot: p.potential,
      nat: p.nationality,
      fit: p.fitness,
      mor: p.morale,
      val: Math.round(Number(p.marketValueCents) / 100),
      form,
      status:
        p.status === "active" ? undefined : p.status,
      outFor: outFor(p),
      pace: p.pace,
      shooting: p.shooting,
      passing: p.passing,
      defending: p.defending,
      physical: p.physical,
      goalkeeping: p.goalkeeping,
      trainingFocus: p.trainingFocus ?? undefined,
    };
  });
}
