import Link from "next/link";
import { CrestMark } from "@/components/ui/crest";
import type { DashLeagueRow } from "@/lib/queries/dashboard";
import s from "./dashboard.module.css";

const ROWS = 7;

/** Senin çevrendeki yedi kulüp; tamamı /standings'te. */
export function TableWindow({ rows }: { rows: DashLeagueRow[] }) {
  const me = rows.findIndex((r) => r.isMe);
  const start = Math.max(0, Math.min(me - 3, rows.length - ROWS));
  return (
    <ol className={`glass ${s.list}`} start={start + 1}>
      {rows.slice(start, start + ROWS).map((r, i) => (
        <li key={r.clubId}>
          <Link href={`/club/${r.clubId}`} className={s.rank} data-me={r.isMe || undefined}>
            <i>{start + i + 1}</i>
            <CrestMark club={{ color: r.color, color2: r.color2, short: r.shortName }} size={26} />
            <span>{r.name}</span>
            <b>{r.pts}</b>
          </Link>
        </li>
      ))}
    </ol>
  );
}
