"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { LogoLockup } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/tweaks/theme-toggle";
import s from "./landing.module.css";

export const SECTIONS = [
  ["Kulüpler", "#kulupler"], ["Taktik", "#taktik"], ["Bir Gün", "#gun"], ["Sorular", "#sorular"],
] as const;

export function LandingHeader() {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSolid(!e.isIntersecting));
    if (mark.current) io.observe(mark.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  // Kahramanın üstündeyken sahne iki temada da gece; başlık da öyle kalır.
  const night = !solid && !open;
  return (
    <>
      <div ref={mark} className={s.headerMark} aria-hidden />
      <header className={s.header} data-solid={!night || undefined} data-theme={night ? "dark" : undefined}>
        <div className={s.headerRow}>
          <Link href="/" className={s.brand} aria-label="ElevenForge"><LogoLockup size={22} icon="anvil" /></Link>
          <nav className={s.nav} aria-label="Sayfa bölümleri">
            {SECTIONS.map(([t, h]) => <a key={h} href={h}>{t}</a>)}
          </nav>
          <div className={s.headerEnd}>
            <ThemeToggle />
            <Link href="/login" className="btn btn-ghost">Giriş Yap</Link>
            <Link href="/register" className="btn btn-primary">Ligini Kur</Link>
          </div>
          <button
            ref={toggle}
            type="button"
            className={s.menuBtn}
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
        {open && (
          <div id="lp-menu" className={s.menu}>
            {SECTIONS.map(([t, h]) => <a key={h} href={h} onClick={() => setOpen(false)}>{t}</a>)}
            <div className={s.menuEnd}>
              <Link href="/login" className="btn">Giriş Yap</Link>
              <Link href="/register" className="btn btn-primary">Ligini Kur</Link>
              <ThemeToggle />
            </div>
          </div>
        )}
      </header>
    </>
  );
}
