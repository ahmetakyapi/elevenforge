/**
 * Davet koduyla var olan bir ligde bir bot kulübünün başına geçer. Lobi ve kodla
 * kayıt aynı yolu kullanır.
 *
 * Kulüp seçilir, dağıtılmaz. Seçmeden katılana (kodla kaydolan) üst ligin orta
 * sırasından bir kulüp verilir: ne şampiyonluk adayı ne düşme adayı.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, feedEvents, leagues, transferBids, transferOffers, users } from "@/lib/schema";
import { STARTING_CONFIDENCE } from "@/lib/season-rules";
import { deriveShortName } from "@/lib/utils";

export type JoinResult =
  | { ok: true; leagueId: string; clubId: string }
  | { ok: false; error: string };

const refuse = (error: string): JoinResult => ({ ok: false, error });

const UNIQUE_VIOLATION = "23505";

export async function joinLeagueByInviteCode(input: {
  userId: string;
  inviteCode: string;
  teamName?: string;
  /** Menajerin seçtiği kulüp. */
  clubId?: string;
}): Promise<JoinResult> {
  const code = input.inviteCode.trim().toUpperCase();
  if (code.length === 0) return refuse("Davet kodu boş.");
  const [league] = await db.select().from(leagues).where(eq(leagues.inviteCode, code)).limit(1);
  if (!league) return refuse("Davet kodu bulunamadı.");
  if (league.status === "finished") return refuse("Bu lig sona ermiş.");

  const all = await db.select().from(clubs).where(eq(clubs.leagueId, league.id));
  if (all.some((c) => c.ownerUserId === input.userId)) return refuse("Zaten bu ligdesin.");
  const free = all.filter((c) => c.isBot);
  if (free.length === 0) return refuse("Lig dolu, bot kalmadı.");

  let wishes = free.filter((c) => c.id === input.clubId);
  if (input.clubId) {
    // Seçtiği kulüp az önce kapıldıysa yerine sessizce başkası verilmez.
    if (wishes.length === 0) return refuse("Bu kulüp artık müsait değil, başka seç.");
  } else {
    const top = free.filter((c) => c.division === 1);
    const ranked = (top.length > 0 ? top : free).sort((a, b) => b.prestige - a.prestige);
    const middle = Math.floor(ranked.length / 2);
    wishes = ranked
      .map((club, i) => ({ club, away: Math.abs(i - middle) }))
      .sort((a, b) => a.away - b.away)
      .map(({ club }) => club);
  }

  const teamName = (input.teamName ?? "").trim();
  try {
    return await db.transaction(async (tx) => {
      for (const wish of wishes) {
        // Koşullu yazım: aynı kulübe aynı anda uzanan iki kişiden yalnız biri alır.
        const [club] = await tx
          .update(clubs)
          .set({
            ownerUserId: input.userId,
            isBot: false,
            aiManaged: false,
            boardConfidence: STARTING_CONFIDENCE,
            ...(teamName.length >= 2
              ? { name: teamName, shortName: deriveShortName(teamName) }
              : {}),
          })
          .where(and(eq(clubs.id, wish.id), eq(clubs.isBot, true)))
          .returning();
        if (!club) continue;

        await tx
          .update(users)
          .set({ currentLeagueId: league.id })
          .where(eq(users.id, input.userId));
        // Eski yönetimin masada bıraktığı teklifler yeni menajerin parasını harcamaz.
        await tx
          .update(transferOffers)
          .set({ status: "withdrawn", respondedAt: new Date() })
          .where(
            and(
              eq(transferOffers.fromClubId, club.id),
              inArray(transferOffers.status, ["pending", "countered"]),
            ),
          );
        await tx
          .update(transferBids)
          .set({ status: "withdrawn" })
          .where(and(eq(transferBids.bidderClubId, club.id), eq(transferBids.status, "active")));
        await tx.insert(feedEvents).values({
          leagueId: league.id,
          clubId: club.id,
          eventType: "morale",
          text: `${club.name} yeni bir teknik direktöre emanet edildi.`,
        });
        return { ok: true as const, leagueId: league.id, clubId: club.id };
      }
      return refuse(
        input.clubId ? "Bu kulüp artık müsait değil, başka seç." : "Lig dolu, bot kalmadı.",
      );
    });
  } catch (err) {
    // Bir menajerin bir ligde tek kulübü olur: çift tıklamada ikinci istek burada durur.
    const cause = (err as { cause?: { code?: string } }).cause;
    if (((err as { code?: string }).code ?? cause?.code) === UNIQUE_VIOLATION) {
      return refuse("Zaten bu ligdesin.");
    }
    throw err;
  }
}
