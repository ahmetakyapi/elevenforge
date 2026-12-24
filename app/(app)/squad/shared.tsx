import type { Player, Position } from "@/types";
import s from "./squad.module.css";

export const GROUPS: ReadonlyArray<{ pos: Position; label: string }> = [
  { pos: "GK", label: "Kaleci" },
  { pos: "DEF", label: "Defans" },
  { pos: "MID", label: "Orta Saha" },
  { pos: "FWD", label: "Forvet" },
];

export type AttrKey = "pace" | "shooting" | "passing" | "defending" | "physical" | "goalkeeping";

/** Her ekranda aynı sıra: iki oyuncu bakılınca karşılaştırılabilsin. */
export const ATTRS: ReadonlyArray<{ key: AttrKey; label: string }> = [
  { key: "pace", label: "Hız" },
  { key: "shooting", label: "Şut" },
  { key: "passing", label: "Pas" },
  { key: "defending", label: "Defans" },
  { key: "physical", label: "Fizik" },
  { key: "goalkeeping", label: "Kalecilik" },
];

export const playerKey = (p: Player) => p.id ?? p.n;
export const avgOf = (list: Player[], pick: (p: Player) => number) =>
  list.length ? list.reduce((sum, p) => sum + pick(p), 0) / list.length : 0;
export const avgForm = (p: Player) => avgForms(p.form);
const avgForms = (form?: number[]) => (form?.length ? form.reduce((a, b) => a + b, 0) / form.length : 0);
export const dec = (n: number) => n.toFixed(1).replace(".", ",");

const STATUS: Record<NonNullable<Player["status"]>, { label: string; tone?: string }> = {
  injured: { label: "Sakat", tone: "var(--danger)" },
  suspended: { label: "Cezalı", tone: "var(--warn)" },
  training: { label: "Antrenmanda" },
  listed: { label: "Satışta" },
};

/** Renk yalnız oynayamayana; antrenman ve satış bilgi, uyarı değil. */
export function StatusMark({ player: { status, outFor } }: { player: Player }) {
  if (!status) return null;
  const { label, tone } = STATUS[status];
  return <em className={s.status} style={{ color: tone }}>{label}{outFor && `, ${outFor}`}</em>;
}
