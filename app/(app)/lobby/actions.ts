"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { leagues } from "@/lib/schema";
import { loadInvite } from "@/lib/queries/joinable";
import { joinLeagueByInviteCode } from "@/lib/actions/join-league";
import { createStarterLeague } from "@/lib/actions/create-league";
import { rateLimit, tooMany } from "@/lib/rate-limit";
import { getSessionUserId } from "@/lib/session";
import { displayNameSchema, inviteCodeSchema, matchTimeSchema, uuidSchema, validate } from "@/lib/validation";

const NO_SESSION = { ok: false as const, error: "Oturumun kapanmış. Yeniden giriş yap." };

/** Kod aramak ve katılmak aynı sayaçtan düşer; kodlar sırayla denenemesin. */
const codeTries = (userId: string) => rateLimit(`invite:${userId}`, 10, 60_000);

/**
 * Look up a league by its invite code and list the clubs still available.
 *
 * Separate from joining so the picker can be shown BEFORE anything is
 * claimed — the code is validated once, the manager chooses, and only then
 * does a club change hands.
 */
export async function previewInvite(input: { inviteCode: string }) {
  const userId = await getSessionUserId();
  if (!userId) return NO_SESSION;
  const code = validate(inviteCodeSchema, input.inviteCode);
  if (!code.ok) return code;
  const tried = codeTries(userId);
  if (!tried.ok) return tooMany(tried.retryAfterMs);
  return loadInvite(code.data, userId);
}

const joinSchema = z.object({
  inviteCode: inviteCodeSchema,
  clubId: uuidSchema,
  teamName: displayNameSchema.optional(),
});

export async function joinByInvite(input: z.input<typeof joinSchema>) {
  const userId = await getSessionUserId();
  if (!userId) return NO_SESSION;
  const parsed = validate(joinSchema, input);
  if (!parsed.ok) return parsed;
  const tried = codeTries(userId);
  if (!tried.ok) return tooMany(tried.retryAfterMs);
  const result = await joinLeagueByInviteCode({ userId, ...parsed.data });
  if (!result.ok) return result;
  revalidatePath("/dashboard");
  revalidatePath("/lobby");
  return result;
}

const newLeagueSchema = z.object({
  teamName: displayNameSchema,
  matchTime: matchTimeSchema,
  manualAdvanceEnabled: z.boolean(),
});

/** Her yeni lig ~1.600 satır yazar. */
const MAX_LEAGUES = 3;

export async function createNewLeague(input: z.input<typeof newLeagueSchema>) {
  const userId = await getSessionUserId();
  if (!userId) return NO_SESSION;
  const parsed = validate(newLeagueSchema, input);
  if (!parsed.ok) return parsed;
  const [mine] = await db
    .select({ leagues: count() })
    .from(leagues)
    .where(eq(leagues.createdByUserId, userId));
  if (mine.leagues >= MAX_LEAGUES) {
    return {
      ok: false as const,
      error: `En çok ${MAX_LEAGUES} lig kurabilirsin. Başka liglere kodla katılabilirsin.`,
    };
  }
  // Aynı anda gelen istekler yukarıdaki sayıyı birlikte eski görür.
  const tried = rateLimit(`league:${userId}`, MAX_LEAGUES, 60 * 60_000);
  if (!tried.ok) return tooMany(tried.retryAfterMs);
  const fresh = await createStarterLeague({ userId, ...parsed.data });
  revalidatePath("/dashboard");
  revalidatePath("/lobby");
  return { ok: true as const, ...fresh };
}
