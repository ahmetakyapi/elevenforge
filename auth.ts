import { compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { db } from "@/lib/db";
import { clientIpFrom, rateLimit, refund } from "@/lib/rate-limit";
import { users } from "@/lib/schema";

const WINDOW_MS = 15 * 60_000;
const TRIES_PER_IP = 20;
const TRIES_PER_EMAIL = 10;

// Kayıtsız e-postada da şifre karşılaştırılır; yoksa yanıtın hızı hangi
// adresin kayıtlı olduğunu söyler. Rastgele bir metnin özeti, kimseyi açmaz.
const NO_USER_HASH = "$2b$12$6IQhCQF8hnaYbB4uYkw.NeDBIBhyNMtCDZzwh44IvzHQJpzKwiZ/y";

/** Kalan süreyi giriş eylemine taşır (app/(auth)/login/actions.ts). */
export class TooManySignIns extends CredentialsSignin {
  code = "too_many";
  constructor(readonly retryAfterMs: number) {
    super();
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(creds, request) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        const password = String(creds?.password ?? "");
        if (!email || !password) return null;
        // Sınır burada, giriş eyleminde değil: /api/auth/callback/credentials
        // doğrudan çağrılınca da buradan geçer.
        const ipKey = `sign-in:ip:${clientIpFrom(request.headers)}`;
        const emailKey = `sign-in:email:${email}`;
        const byIp = rateLimit(ipKey, TRIES_PER_IP, WINDOW_MS);
        if (!byIp.ok) throw new TooManySignIns(byIp.retryAfterMs);
        const byEmail = rateLimit(emailKey, TRIES_PER_EMAIL, WINDOW_MS);
        if (!byEmail.ok) throw new TooManySignIns(byEmail.retryAfterMs);

        const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        const ok = await compare(password, u?.passwordHash ?? NO_USER_HASH);
        if (!u || !ok) return null;
        refund(ipKey);
        refund(emailKey);
        return { id: u.id, email: u.email, name: u.name };
      },
    }),
  ],
});
