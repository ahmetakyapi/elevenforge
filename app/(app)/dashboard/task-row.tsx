import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import s from "./dashboard.module.css";

type Props = {
  Icon: LucideIcon;
  title: string;
  note: ReactNode;
  /** Oyuncudan bir karar bekliyor; bekleyen iş öne çıkar, biten sessizleşir. */
  waiting?: boolean;
} & ({ href: string; onOpen?: never } | { href?: never; onOpen: () => void });

/** Kulüp işi: bir satır, dokununca kendi penceresi ya da sayfası. */
export function TaskRow({ Icon, title, note, waiting = false, href, onOpen }: Props) {
  const inner = (
    <>
      <Icon size={20} strokeWidth={1.6} aria-hidden />
      <span className={s.taskText}>
        <b>{title}</b>
        <span>{note}</span>
      </span>
      {waiting && <i className={s.dot} title="Kararını bekliyor" />}
      <ChevronRight size={18} strokeWidth={1.6} aria-hidden />
    </>
  );
  return href ? (
    <Link href={href} className={s.task} data-waiting={waiting || undefined}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={s.task} data-waiting={waiting || undefined} aria-haspopup="dialog" onClick={onOpen}>
      {inner}
    </button>
  );
}
