import type { NextRequest } from "next/server";
import { loadMessages } from "@/lib/queries/crew";
import { tryLeagueContext } from "@/lib/session";
import { uuidSchema } from "@/lib/validation";

/** Açık sohbetin beş saniyede bir sorduğu uç: `after` kimlikli mesajdan sonrakiler. */
export async function GET(req: NextRequest) {
  const ctx = await tryLeagueContext();
  if (!ctx) return new Response(null, { status: 401 });
  const after = uuidSchema.safeParse(req.nextUrl.searchParams.get("after"));
  return Response.json(
    { leagueId: ctx.league.id, messages: await loadMessages(ctx, after.data) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
