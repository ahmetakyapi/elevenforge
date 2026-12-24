"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CrestMark } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import s from "@/components/auth/auth.module.css";
import { PasswordInput } from "@/components/auth/password-input";
import { UNREACHABLE } from "@/lib/online";
import { deriveShortName } from "@/lib/utils";
import { register } from "./actions";

// lib/validation.ts → passwordSchema ile aynı sınır.
const MIN_PASSWORD = 8;

export function RegisterForm({ code }: { code: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [team, setTeam] = useState("");
  const [invite, setInvite] = useState(code);
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();

  const emailValid = /.+@.+\..+/.test(email);
  const passValid = p1.length >= MIN_PASSWORD;
  const passMatch = p1 !== "" && p1 === p2;
  const canSubmit = emailValid && passValid && passMatch && team.trim().length >= 2;
  const short = team.trim().length >= 2 ? deriveShortName(team) : "EF";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setStatus("pending");
    setErr(null);
    const result = await register({
      email,
      password: p1,
      teamName: team,
      inviteCode: invite,
    }).catch(() => UNREACHABLE);
    if (!result.ok) {
      setStatus("error");
      setErr(result.error);
      return;
    }
    if (invite) {
      router.push(`/lobby?kod=${result.inviteCode}`);
      return;
    }
    toast({
      title: "Takımın kuruldu",
      body: `${team}, davet kodun: ${result.inviteCode}`,
      accent: "var(--indigo)",
    });
    router.push("/dashboard");
  };
  const pending = status === "pending";

  return (
    <form onSubmit={handleSubmit} className={s.form}>
      <h1>Takımını Kur</h1>
      <p className={s.lead}>
        Kodun varsa arkadaşının liginde kulübünü seçersin, yoksa ligini sen kurarsın.
      </p>
      <div className={s.fields}>
        <div className={s.team}>
          <span className={s.crest}>
            <CrestMark key={short} club={{ color: "#001a4b", color2: "#ffed00", short }} size={70} />
          </span>
          <label className={s.field}>
            Takım Adı
            <input
              className="input"
              placeholder="İstanbul Şehir FK"
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              maxLength={40}
              required
            />
          </label>
        </div>
        <label className={s.field}>
          E-posta
          <input
            className={`input ${email && emailValid ? "valid" : ""}`}
            type="email"
            placeholder="sen@ornek.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className={s.field}>
          Şifre
          <PasswordInput
            className={passValid ? "valid" : ""}
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
          />
          <small>En az {MIN_PASSWORD} karakter</small>
        </label>
        <label className={s.field}>
          Şifre Tekrar
          <PasswordInput
            className={p2 ? (passMatch ? "valid" : "invalid") : ""}
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            autoComplete="new-password"
          />
          {p2 && !passMatch && <small data-bad>İki şifre aynı değil.</small>}
        </label>
        <label className={s.field}>
          Davet Kodu (İsteğe Bağlı)
          <input
            className={`input ${s.code}`}
            placeholder="Arkadaşının gönderdiği 6 haneli kod"
            value={invite}
            onChange={(e) => setInvite(e.target.value.toUpperCase())}
            maxLength={6}
            autoComplete="off"
          />
        </label>
        {err && <p className={s.error} role="alert">{err}</p>}
        <button
          type="submit"
          className={`btn btn-primary ${s.submit}`}
          disabled={!canSubmit || pending}
        >
          {invite
            ? pending ? "Hesabın Açılıyor…" : "Hesabımı Aç"
            : pending ? "Takımın Kuruluyor…" : "Takımımı Kur"}
        </button>
      </div>
      <p className={s.swap}>
        Zaten hesabın var mı?
        <Link href={invite ? `/login?from=${encodeURIComponent(`/lobby?kod=${invite}`)}` : "/login"}>Giriş Yap</Link>
      </p>
    </form>
  );
}
