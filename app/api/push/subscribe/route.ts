import { NextResponse } from "next/server";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { pushSubscriptions } from "@/lib/schema";
import { getSessionUserId } from "@/lib/session";

/**
 * Sunucu bu adrese istek atar; yalnız tarayıcıların gerçek itme sunucuları
 * kabul edilir, yoksa isteyen herkes sunucuyu istediği adrese yollardı.
 */
const PUSH_HOST =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const endpointSchema = z.url({ protocol: /^https$/, hostname: PUSH_HOST }).max(2_000);
const subscriptionSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Bir menajerin tarayıcıları; fazlası gelince en eskisi düşer. */
const MAX_PER_USER = 10;

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });

  const { endpoint, keys } = parsed.data;
  // Aynı tarayıcıda başka hesapla girilmişse bildirimler artık onundur.
  const owned = { userId, p256dh: keys.p256dh, auth: keys.auth, createdAt: new Date() };
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, ...owned })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: owned });
  const newest = db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .orderBy(desc(pushSubscriptions.createdAt))
    .limit(MAX_PER_USER);
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), notInArray(pushSubscriptions.id, newest)));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = z.object({ endpoint: z.string() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, parsed.data.endpoint)));
  return NextResponse.json({ ok: true });
}
