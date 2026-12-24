"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, LogOut, Menu, Settings, User2, Users2, Wallet } from "lucide-react";
import { signOutAction } from "@/app/(app)/session-actions";
import { switchLeagueAction } from "@/app/(app)/switch-league-action";
import { PushSubscribeButton } from "@/components/push-subscribe";
import { AppearanceControls } from "@/components/tweaks/tweaks-panel";
import { CrestMark, type KitClub } from "@/components/ui/crest";
import s from "./shell.module.css";

export type OwnedLeague = { leagueId: string; clubId: string; leagueName: string; clubName: string };

const LINKS = [
  { href: "/finances", label: "Finans", Icon: Wallet },
  { href: "/profile", label: "Profil", Icon: User2 },
  { href: "/league-settings", label: "Lig Ayarları", Icon: Settings },
  { href: "/lobby", label: "Lig Kur, Katıl", Icon: Users2 },
];

/**
 * Kulübün ve hesabın tek menüsü. Masaüstünde armanın altında açılır,
 * telefonda ekranın altından gelen sayfa olur; içerik aynı.
 */
export function ClubMenu({
  crest,
  clubName,
  leagueId,
  owned,
  balance,
}: {
  crest: KitClub | null;
  clubName: string | null;
  leagueId: string | null;
  owned: OwnedLeague[];
  balance: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Gezinince kapanır; efekt yerine çizimde, eski sayfanın menüsü bir kare
  // bile yeni sayfanın üstünde kalmasın.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const opener = trigger.current;
    panel.current?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener?.focus();
    };
    const onFocus = (e: FocusEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  const switchTo = (id: string) =>
    startTransition(async () => {
      const res = await switchLeagueAction({ leagueId: id });
      if (!res.ok) return;
      setOpen(false);
      router.refresh();
    });

  return (
    <div ref={root} className={s.menuRoot}>
      <button
        ref={trigger}
        type="button"
        className={s.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={clubName ? `${clubName} menüsü` : "Menü"}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={s.triggerWide}>
          {crest ? <CrestMark club={crest} size={28} /> : <User2 size={18} strokeWidth={1.7} aria-hidden />}
          <ChevronDown size={14} strokeWidth={1.8} aria-hidden />
        </span>
        <Menu className={s.triggerPhone} size={22} strokeWidth={1.7} aria-hidden />
      </button>
      {open && (
        <>
          <div className={s.scrim} aria-hidden onClick={() => setOpen(false)} />
          <div ref={panel} className={s.menu} role="dialog" aria-label="Kulüp Menüsü" tabIndex={-1}>
            {owned.map((o) => {
              const current = o.leagueId === leagueId;
              return (
                <button
                  key={o.leagueId}
                  type="button"
                  className={s.league}
                  aria-pressed={current}
                  disabled={pending || current}
                  onClick={() => switchTo(o.leagueId)}
                >
                  <span>
                    <b>{o.clubName}</b>
                    <small>{o.leagueName}</small>
                  </span>
                  {current && owned.length > 1 && <Check size={16} strokeWidth={2} aria-hidden />}
                </button>
              );
            })}
            <nav className={s.links} aria-label="Kulüp ve Hesap">
              {LINKS.map(({ href, label, Icon }) => (
                <Link key={href} href={href} aria-current={isActivePathExact(pathname, href)}>
                  <Icon size={16} strokeWidth={1.7} aria-hidden />
                  {label}
                  {href === "/finances" && balance && <em>{balance}</em>}
                </Link>
              ))}
            </nav>
            <div className={s.prefs}>
              <AppearanceControls />
              <PushSubscribeButton full />
            </div>
            <form action={signOutAction}>
              <button type="submit" className={s.out}>
                <LogOut size={16} strokeWidth={1.7} aria-hidden />
                Çıkış Yap
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

const isActivePathExact = (pathname: string, href: string) => (pathname === href ? ("page" as const) : undefined);
