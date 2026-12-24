import { and, count, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clubs, leagues } from "@/lib/schema";
import { getSessionUserId } from "@/lib/session";
import { USER_PACK } from "@/lib/squad-packs";
import { inviteCodeSchema } from "@/lib/validation";
import { previewInvite } from "./actions";
import { LobbyClient, type LobbyLeagueRow } from "./lobby-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Liglerin" };

async function loadLeagues(userId: string): Promise<LobbyLeagueRow[]> {
  const manager = alias(clubs, "manager");
  return db
    .select({
      clubName: clubs.name,
      clubShort: clubs.shortName,
      clubColor: clubs.color,
      clubColor2: clubs.color2,
      leagueId: leagues.id,
      leagueName: leagues.name,
      weekNumber: leagues.weekNumber,
      humanCount: count(manager.id),
    })
    .from(clubs)
    .innerJoin(leagues, eq(leagues.id, clubs.leagueId))
    .leftJoin(manager, and(eq(manager.leagueId, leagues.id), eq(manager.isBot, false)))
    .where(eq(clubs.ownerUserId, userId))
    .groupBy(clubs.id, leagues.id)
    .orderBy(desc(clubs.createdAt));
}

export default async function LobbyPage({ searchParams }: { searchParams: Promise<{ kod?: string }> }) {
  const code = inviteCodeSchema.safeParse((await searchParams).kod).data;
  const userId = await getSessionUserId();
  const [rows, found, session] = await Promise.all([
    userId ? loadLeagues(userId) : [],
    // Davet bağlantısıyla gelen kodu yeniden yazmaz, doğrudan kulübünü seçer.
    code ? previewInvite({ inviteCode: code }) : null,
    auth(),
  ]);
  const { color, color2 } = USER_PACK.club;
  return (
    <LobbyClient
      leagues={rows}
      creatorKit={{ color, color2 }}
      invite={code && found ? { code, found } : undefined}
      // Kodla kaydolan takım adını az önce yazdı; kulübüne o adı önerelim.
      teamName={rows.length === 0 ? (session?.user?.name ?? "") : ""}
    />
  );
}
