import Link from "next/link";
import type { ReactNode } from "react";
import { LogoLockup } from "@/components/brand/logo";
import { Stadium } from "@/components/landing/stadium";
import s from "./auth.module.css";

export function AuthShell({ children }: { children: ReactNode }) {
  const logo = (
    <Link href="/" className={s.logo} aria-label="ElevenForge, ana sayfa">
      <LogoLockup size={22} icon="anvil" />
    </Link>
  );
  return (
    <main className={s.shell}>
      <div className={s.scene} data-theme="dark">
        <Stadium />
        {logo}
        <div className={s.copy}>
          <p>36 Kulüp. 2 Lig. 1 Efsane.</p>
          <p>Maçlar her gün ligin seçtiği saatte, hep birlikte.</p>
        </div>
      </div>
      <div className={s.side}>
        {logo}
        {children}
      </div>
    </main>
  );
}
