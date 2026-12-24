import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { secondaryRolesOf } from "@/lib/formations";
import { outFor } from "@/lib/queries/squad";
import { players } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { draftOf, parsePresets } from "./sheet";
import TacticUi from "./tactic-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Taktik" };

export default async function TacticPage() {
  const { club } = await requireLeagueContext();
  const squad = await db
    .select({
      id: players.id,
      name: players.name,
      jerseyNumber: players.jerseyNumber,
      position: players.position,
      role: players.role,
      secondaryRoles: players.secondaryRoles,
      overall: players.overall,
      pace: players.pace,
      shooting: players.shooting,
      passing: players.passing,
      defending: players.defending,
      physical: players.physical,
      goalkeeping: players.goalkeeping,
      fitness: players.fitness,
      morale: players.morale,
      status: players.status,
      injuryUntil: players.injuryUntil,
      suspensionMatchesLeft: players.suspensionMatchesLeft,
    })
    .from(players)
    .where(eq(players.clubId, club.id))
    .orderBy(desc(players.overall), players.id);

  return (
    <TacticUi
      clubId={club.id}
      club={{ color: club.color, color2: club.color2, short: club.shortName }}
      squad={squad.map((p) => ({ ...p, secondaryRoles: secondaryRolesOf(p), outFor: outFor(p) }))}
      saved={draftOf(club)}
      presets={parsePresets(club.tacticPresets)}
      now={new Date()}
    />
  );
}
