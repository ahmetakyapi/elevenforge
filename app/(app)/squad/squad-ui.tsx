"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { roleName } from "@/lib/role-names";
import { fmtEUR } from "@/lib/utils";
import type { Player, Position } from "@/types";
import { ComparePanel } from "./compare-panel";
import { PlayerSheet } from "./player-sheet";
import { GROUPS, playerKey, StatusMark } from "./shared";
import s from "./squad.module.css";

const SORTS = {
  ovr: { label: "Güce Göre", by: (a: Player, b: Player) => b.ovr - a.ovr },
  pot: { label: "Potansiyele Göre", by: (a: Player, b: Player) => b.pot - a.pot },
  fit: { label: "Kondisyona Göre", by: (a: Player, b: Player) => (b.fit ?? 0) - (a.fit ?? 0) },
  age: { label: "Yaşa Göre", by: (a: Player, b: Player) => a.age - b.age },
  val: { label: "Değere Göre", by: (a: Player, b: Player) => (b.val ?? 0) - (a.val ?? 0) },
} as const;
type SortKey = keyof typeof SORTS;

/** "İrfan" ile "irfan" Türkçe kuralıyla eşleşsin. */
const fold = (t: string) => t.toLocaleLowerCase("tr").trim();

export default function SquadUi({ squad, club }: { squad: Player[]; club: KitClub }) {
  const [filter, setFilter] = useState<Position | "ALL">("ALL");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("ovr");
  /* Seçim kimlikle tutulur. Nesne tutulunca antrenmana alınan oyuncunun
     penceresi yenilenen veriyi görmüyor, eski düğmeyi göstermeye devam
     ediyordu. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [compare, setCompare] = useState<string[] | null>(null);

  const find = (id?: string | null) => (id ? squad.find((p) => playerKey(p) === id) : undefined);
  const open = find(openId);
  const [a, b] = [find(compare?.[0]), find(compare?.[1])];

  const select = (p: Player) => {
    const id = playerKey(p);
    if (!compare) setOpenId(id);
    else setCompare(compare.includes(id) ? null : [compare[0], id]);
  };

  const groups = useMemo(() => {
    const list = squad.filter((p) => fold(p.n).includes(fold(q))).sort(SORTS[sort].by);
    return GROUPS.filter((g) => filter === "ALL" || g.pos === filter)
      .map((g) => ({ ...g, list: list.filter((p) => p.pos === g.pos) }))
      .filter((g) => g.list.length > 0);
  }, [squad, filter, q, sort]);

  return (
    <>
      <div className={s.toolbar}>
        <div className={s.tabs} role="group" aria-label="Mevki">
          {[{ pos: "ALL" as const, label: "Tümü" }, ...GROUPS].map(({ pos, label }) => (
            <button key={pos} type="button" aria-pressed={filter === pos} onClick={() => setFilter(pos)}>
              {label}
            </button>
          ))}
        </div>
        <label className={s.search}>
          <Search size={18} strokeWidth={1.7} aria-hidden />
          <input type="search" placeholder="Oyuncu ara" aria-label="Oyuncu ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className={`input ${s.sort}`} aria-label="Sıralama" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {groups.length === 0 && (
        <div className={`glass ${s.none}`}>
          <p>Bu aramaya uyan oyuncun yok.</p>
          <button type="button" className="btn" onClick={() => { setQ(""); setFilter("ALL"); }}>Bütün Kadroyu Göster</button>
        </div>
      )}
      {groups.map(({ pos, label, list }) => (
        <section key={pos} className={s.group} aria-label={label}>
          <header className={`${s.row} ${s.head}`}>
            <h2>{label}</h2>
            <span>Yaş</span>
            <span>Değer</span>
            <span>Kondisyon</span>
            <span>Potansiyel</span>
            <span>Güç</span>
          </header>
          <ul className={`glass ${s.list}`}>
            {list.map((p) => (
              <li key={playerKey(p)}>
                <button
                  type="button"
                  className={s.row}
                  aria-haspopup={compare ? undefined : "dialog"}
                  data-on={compare?.includes(playerKey(p)) || undefined}
                  onClick={() => select(p)}
                >
                  <span className={s.who}>
                    <Shirt club={club} number={p.num} size={38} keeper={p.pos === "GK"} />
                    <span>
                      <b>{p.n}</b>
                      <small>{roleName(p.role)}<StatusMark status={p.status} /></small>
                    </span>
                  </span>
                  <span>{p.age}</span>
                  <span>{fmtEUR(p.val ?? 0)}</span>
                  <span data-low={(p.fit ?? 0) < 75 || undefined}>{p.fit ?? 0}</span>
                  {/* Yalnız gelişecek olanda: gücüyle aynı sayı bilgi değil. */}
                  <span>{p.pot > p.ovr ? p.pot : ""}</span>
                  <b>{p.ovr}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {compare && !(a && b) && (
        <div className={s.dock} role="status">
          <span><b>{a?.n}</b> kiminle karşılaşsın?</span>
          <button type="button" className="btn btn-sm" onClick={() => setCompare(null)}>Vazgeç</button>
        </div>
      )}
      {open && <PlayerSheet player={open} club={club} onClose={() => setOpenId(null)} onCompare={() => { setCompare([openId!]); setOpenId(null); }} />}
      {a && b && <ComparePanel a={a} b={b} onClose={() => setCompare(null)} />}
    </>
  );
}
