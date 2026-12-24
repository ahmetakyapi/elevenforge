"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import s from "@/components/auth/auth.module.css";
import { PasswordInput } from "@/components/auth/password-input";
import { UNREACHABLE } from "@/lib/online";
import { login } from "./actions";

type Status = "idle" | "pending" | "error";

/**
 * Where to go after signing in.
 *
 * proxy.ts sends a signed-out visitor to `/login?from=/transfer`, but the
 * form always went to /dashboard — a bookmark or an expired session lost the
 * page it was opened for. Read at submit time (not with useSearchParams, which
 * would need its own Suspense boundary here), and only a same-site path: an
 * absolute URL or a protocol-relative "//host" would make this an open
 * redirect.
 *
 * Checked by resolving it the way the browser will, not by string prefix.
 * The URL parser drops tabs and newlines, so "/%09/evil.com" passed a
 * `startsWith("/") && !startsWith("//")` test and then navigated to
 * //evil.com after a successful login.
 *
 * The resolved path is checked AGAIN before it is returned: dot segments
 * collapse during parsing, so "/.//evil.com" or "/a/..//evil.com" resolve to
 * the right origin with the pathname "//evil.com" — which, pushed as-is, is a
 * protocol-relative URL to evil.com.
 */
function returnPath(): string {
  try {
    const origin = window.location.origin;
    const from = new URLSearchParams(window.location.search).get("from");
    if (from && from.startsWith("/")) {
      const url = new URL(from, origin);
      const path = `${url.pathname}${url.search}${url.hash}`;
      if (
        url.origin === origin &&
        !path.startsWith("//") &&
        !path.startsWith("/\\") &&
        new URL(path, origin).origin === origin &&
        url.pathname !== "/login" &&
        !url.pathname.startsWith("/login/")
      ) {
        return path;
      }
    }
  } catch {}
  return "/dashboard";
}

/** `registerHref` davet kodunu taşır: kodla gelen, hesabı yoksa kaydolurken de kaybetmez. */
export function LoginForm({ registerHref }: { registerHref: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("pending");
    setErr(null);
    const result = await login({ email, password: pass }).catch(() => UNREACHABLE);
    if (!result.ok) {
      setStatus("error");
      setErr(result.error);
      return;
    }
    toast({
      title: `Hoş geldin ${result.userName}`,
      body: "Takımın seni bekliyor.",
      accent: "var(--emerald)",
    });
    router.push(returnPath());
  };

  // Sıfırlama akışı ve "beni hatırla" yok: e-posta gönderilmiyor, her oturum
  // zaten 30 gün. Çalışmayan bağlantı göstermektense göstermiyoruz.
  return (
    <form onSubmit={handleSubmit} className={s.form}>
      <h1>Tekrar Hoş Geldin</h1>
      <p className={s.lead}>Takımın kaldığın yerde seni bekliyor.</p>
      <div className={s.fields}>
        <label className={s.field}>
          E-posta
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label className={s.field}>
          Şifre
          <PasswordInput
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {err && <p className={s.error} role="alert">{err}</p>}
        <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={status === "pending"}>
          {status === "pending" ? "Giriş Yapılıyor…" : "Giriş Yap"}
        </button>
      </div>
      <p className={s.swap}>
        Hesabın yok mu?<Link href={registerHref}>Hesap Aç</Link>
      </p>
    </form>
  );
}
