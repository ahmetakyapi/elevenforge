"use server";

import { hash } from "bcryptjs";
import { headers } from "next/headers";
import { z } from "zod";
import { signIn } from "@/auth";
import { db } from "@/lib/db";
import { clientIpFrom, rateLimit, tooMany } from "@/lib/rate-limit";
import { users } from "@/lib/schema";
import { createStarterLeague } from "@/lib/actions/create-league";
import { loadInvite } from "@/lib/queries/joinable";
import {
  displayNameSchema,
  emailSchema,
  inviteCodeSchema,
  passwordSchema,
  validate,
  type ActionFailure,
} from "@/lib/validation";

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  teamName: displayNameSchema,
  inviteCode: z.union([z.literal(""), inviteCodeSchema]),
});

/**
 * Hesabı açar. Kodla gelen hiçbir lige sokulmaz: kulübünü lobide kendi seçer
 * (/lobby?kod=...). Kodsuz gelenin kendi ligi kurulur, davet kodu döner.
 */
export async function register(
  input: z.input<typeof registerSchema>,
): Promise<{ ok: true; inviteCode: string } | ActionFailure> {
  const parsed = validate(registerSchema, input);
  if (!parsed.ok) return parsed;
  const { email, password, teamName, inviteCode } = parsed.data;
  const ip = clientIpFrom(await headers());

  // Yanlış kod hesap açılmadan söylenir: açılmış hesapla yeniden denense
  // "zaten kayıtlı" çıkardı, kendi ligine düşürmek de katıldı sandırırdı.
  if (inviteCode) {
    const tried = rateLimit(`invite:${ip}`, 10, 60_000);
    if (!tried.ok) return tooMany(tried.retryAfterMs);
    const invite = await loadInvite(inviteCode);
    if (!invite.ok) return invite;
  }

  // Her yeni lig ~1.600 satır yazar ve kayıt oturum istemez; IP başına
  // sınırlıdır. Kodla gelen tek satır yazar, aynı evdeki arkadaşlar takılmasın.
  const limited = inviteCode
    ? rateLimit(`register-invited:${ip}`, 20, 60 * 60_000)
    : rateLimit(`register:${ip}`, 5, 60 * 60_000);
  if (!limited.ok) return tooMany(limited.retryAfterMs);

  // Aynı anda gelen iki kayıttan hangisinin geçeceğine e-postanın benzersiz
  // indeksi karar verir; önce bakıp sonra yazmak ikisini de geçirirdi.
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash: await hash(password, 12), name: teamName })
    .onConflictDoNothing({ target: users.email })
    .returning();
  if (!user) return { ok: false, error: "Bu e-posta zaten kayıtlı." };

  const league = inviteCode ? null : await createStarterLeague({ userId: user.id, teamName });

  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch {
    // Hesap açıldı; kendiliğinden girilemezse giriş sayfasından girer.
  }

  return { ok: true, inviteCode: league?.inviteCode ?? inviteCode };
}
