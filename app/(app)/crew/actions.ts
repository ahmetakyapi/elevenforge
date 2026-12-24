"use server";

import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/lib/db";
import { messageView } from "@/lib/queries/crew";
import { rateLimit, waitText } from "@/lib/rate-limit";
import { chatMessages } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { chatBodySchema, uuidSchema, validate } from "@/lib/validation";

/** At most 8 messages per 30s window, and 40 per 10 minutes. */
const BURST_LIMIT = 8;
const BURST_WINDOW_MS = 30_000;
const SUSTAINED_LIMIT = 40;
const SUSTAINED_WINDOW_MS = 10 * 60_000;

const tooFast = (waitMs: number) => ({
  ok: false as const,
  error: `Çok hızlı yazıyorsun, ${waitText(waitMs)} bekle.`,
});

/**
 * Mesajı yazar ve yazılan satırı döndürür. Kimlik istemciden gelir: yanıtı
 * yolda kaybolan mesaj yeniden denenince ikinci kez yazılmaz.
 */
export async function sendChatMessage(id: string, body: string) {
  const ctx = await requireLeagueContext();
  const key = validate(uuidSchema, id);
  if (!key.ok) return key;
  const parsed = validate(chatBodySchema, body);
  if (!parsed.ok) return parsed;

  const burst = rateLimit(`chat:${ctx.user.id}`, BURST_LIMIT, BURST_WINDOW_MS);
  if (!burst.ok) return tooFast(burst.retryAfterMs);

  const mine = and(eq(chatMessages.userId, ctx.user.id), eq(chatMessages.leagueId, ctx.league.id));

  // The in-process limiter above is per-instance; this DB check is the one
  // that actually holds when requests land on different serverless instances.
  const now = Date.now();
  const recent = await db
    .select({ sentAt: chatMessages.sentAt })
    .from(chatMessages)
    .where(and(mine, gte(chatMessages.sentAt, new Date(now - SUSTAINED_WINDOW_MS))))
    .orderBy(desc(chatMessages.sentAt))
    .limit(SUSTAINED_LIMIT);
  if (recent.length === SUSTAINED_LIMIT) {
    return tooFast(recent[SUSTAINED_LIMIT - 1].sentAt.getTime() + SUSTAINED_WINDOW_MS - now);
  }

  const [saved] = await db
    .insert(chatMessages)
    .values({ id: key.data, leagueId: ctx.league.id, userId: ctx.user.id, body: parsed.data })
    .onConflictDoUpdate({ target: chatMessages.id, set: { userId: ctx.user.id }, setWhere: mine })
    .returning();
  if (!saved) return { ok: false as const, error: "Gönderilemedi." };
  return {
    ok: true as const,
    message: messageView(ctx, { ...saved, userName: ctx.user.name, clubId: ctx.club.id }),
  };
}
