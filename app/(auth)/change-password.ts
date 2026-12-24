"use server";

import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimit, tooMany } from "@/lib/rate-limit";
import { users } from "@/lib/schema";
import { getSessionUserId } from "@/lib/session";
import { passwordSchema, validate, type ActionFailure } from "@/lib/validation";

export async function changePassword(input: {
  current: string;
  next: string;
}): Promise<{ ok: true } | ActionFailure> {
  const userId = await getSessionUserId();
  if (!userId) return { ok: false, error: "Oturumun kapanmış. Yeniden giriş yap." };
  const next = validate(passwordSchema, input.next);
  if (!next.ok) return next;

  // Açık kalmış bir oturumdan eski şifre denenmesin.
  const tried = rateLimit(`password:${userId}`, 5, 15 * 60_000);
  if (!tried.ok) return tooMany(tried.retryAfterMs);

  const [user] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || !(await compare(String(input.current), user.passwordHash))) {
    return { ok: false, error: "Şu anki şifren yanlış." };
  }
  await db.update(users).set({ passwordHash: await hash(next.data, 12) }).where(eq(users.id, userId));
  return { ok: true };
}
