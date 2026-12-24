"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Dialog } from "@/app/(app)/dashboard/dialog";
import { changePassword } from "@/app/(auth)/change-password";
import auth from "@/components/auth/auth.module.css";
import { PasswordInput } from "@/components/auth/password-input";
import { useToast } from "@/components/ui/toast";
import { UNREACHABLE } from "@/lib/online";

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  // Açılan <dialog> odağı ilk düğmeye, "Kapat"a verir; autoFocus yetişemez.
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await changePassword({ current, next }).catch(() => UNREACHABLE);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({
        icon: <Check size={18} />,
        title: "Şifren değişti",
        body: "Bir sonraki girişte yeni şifreni kullan.",
        accent: "var(--emerald)",
      });
      onClose();
    });
  };

  return (
    <Dialog title="Şifreyi Değiştir" onClose={onClose} locked={pending}>
      <form className={auth.fields} onSubmit={submit}>
        <label className={auth.field}>
          Şu Anki Şifren
          <PasswordInput
            ref={first}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <label className={auth.field}>
          Yeni Şifren
          <PasswordInput
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            minLength={8}
          />
          <small>En az 8 karakter</small>
        </label>
        {error && <p className={auth.error} role="alert">{error}</p>}
        <button type="submit" className={`btn btn-primary ${auth.submit}`} disabled={pending}>
          {pending ? "Değiştiriliyor…" : "Şifreyi Değiştir"}
        </button>
      </form>
    </Dialog>
  );
}
