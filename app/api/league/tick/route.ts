/**
 * Menajer oyunu açtığında ligin saati geçmişse günü burada oynanır. Günlük
 * zamanlayıcı tek saatte gelir; 21:00'de maçı olan lig onu beklemesin.
 */
import { NextResponse } from "next/server";
import { advanceLeague } from "@/lib/jobs/game-loop";
import { leagueClock } from "@/lib/queries/league-clock";
import { tryLeagueContext } from "@/lib/session";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST() {
  const ctx = await tryLeagueContext();
  if (!ctx) return NextResponse.json({ error: "Oturum yok" }, { status: 401 });
  const now = new Date();
  const { nextAt } = await leagueClock(ctx.league.id);
  if (!nextAt || nextAt > now) return NextResponse.json({ played: false });
  const result = await advanceLeague(ctx.league.id, { deadline: now.getTime() + 200_000 });
  return NextResponse.json({ played: Boolean(result), busy: !result });
}
