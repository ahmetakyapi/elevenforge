"use client";

import { fmtEUR } from "@/lib/utils";
import type { Player } from "@/types";
import { Dialog } from "./dialog";
import { ATTRS, avgForm, dec } from "./shared";
import s from "./squad.module.css";

type Row = { label: string; a: number; b: number; /** Düşük olan iyi. */ low?: boolean; fmt?: (n: number) => string };

/** İki sütun sayı; her satırda iyi olan öne çıkar. */
export function ComparePanel({ a, b, onClose }: { a: Player; b: Player; onClose: () => void }) {
  const rows: Row[] = [
    { label: "Güç", a: a.ovr, b: b.ovr },
    { label: "Potansiyel", a: a.pot, b: b.pot },
    ...ATTRS.filter(({ key }) => key !== "goalkeeping" || a.pos === "GK" || b.pos === "GK").map(({ key, label }) => ({
      label,
      a: a[key] ?? 0,
      b: b[key] ?? 0,
    })),
    { label: "Yaş", a: a.age, b: b.age, low: true },
    { label: "Kondisyon", a: a.fit ?? 0, b: b.fit ?? 0 },
    { label: "Son Maçlar", a: avgForm(a), b: avgForm(b), fmt: (n) => (n ? dec(n) : "Yok") },
    { label: "Değer", a: a.val ?? 0, b: b.val ?? 0, fmt: fmtEUR },
  ];
  return (
    <Dialog title="Karşılaştırma" onClose={onClose}>
      <table className={s.versus}>
        <thead>
          <tr>
            <th scope="col">{a.n}</th>
            <td />
            <th scope="col">{b.n}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const lead = r.a === r.b ? 0 : r.a > r.b !== !!r.low ? 1 : 2;
            const fmt = r.fmt ?? String;
            return (
              <tr key={r.label}>
                <td data-lead={lead === 1 || undefined}>{fmt(r.a)}</td>
                <th scope="row">{r.label}</th>
                <td data-lead={lead === 2 || undefined}>{fmt(r.b)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Dialog>
  );
}
