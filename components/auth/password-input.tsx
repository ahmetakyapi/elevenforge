"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import s from "./auth.module.css";

/** Şifre alanı: yazılanı göstermek tekrar yazdırmaktan daha az hata yaptırır. */
export function PasswordInput({ className = "", ...props }: ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  return (
    <div className={s.password}>
      <input {...props} className={`input ${className}`} type={shown ? "text" : "password"} required />
      <button
        type="button"
        aria-label={shown ? "Şifreyi gizle" : "Şifreyi göster"}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        {shown ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
      </button>
    </div>
  );
}
