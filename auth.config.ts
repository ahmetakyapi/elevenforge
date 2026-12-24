import type { NextAuthConfig } from "next-auth";

/**
 * Oturum çerezini okumaya yeten ayarlar. proxy.ts her istekte bunu yükler;
 * veritabanı ve şifre denetimi (auth.ts) onun paketine girmez.
 */
export const authConfig = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  secret: process.env.AUTH_SECRET,
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.id = (user as { id?: string }).id;
      return token;
    },
    async session({ session, token }) {
      if (token.id && session.user) {
        (session.user as typeof session.user & { id: string }).id =
          token.id as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
