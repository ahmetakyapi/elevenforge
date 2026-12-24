import { CrestMark } from "@/components/ui/crest";
import { LANDING_CLUBS } from "./data";
import type { DayStep } from "./day";
import s from "./landing.module.css";

const club = (id: string) => LANDING_CLUBS.find((c) => c.id === id)!;

function Market() {
  // İndirim oyundaki kuralla aynı: satılmayan ilan her 6 saatte %8 ucuzlar.
  const rows = [
    { id: "ts", i: 8, first: 24 },
    { id: "bjk", i: 5, first: 18.5 },
    { id: "sam", i: 2, first: 9.2 },
  ] as const;
  const eur = (n: number) => `€${n.toFixed(1).replace(".", ",")}M`;
  return (
    <div className={`glass ${s.panel}`}>
      {rows.map((r) => {
        const c = club(r.id);
        const [name, , ovr] = c.xi[r.i];
        return (
          <div key={r.id} className={s.deal}>
            <CrestMark club={c} size={34} />
            <div><b>{name}</b><span>{c.name}</span></div>
            <strong>{ovr}</strong>
            <div className={s.price}><s>{eur(r.first)}</s><b>{eur(r.first * 0.92 ** 2)}</b></div>
          </div>
        );
      })}
    </div>
  );
}

function Training() {
  const c = club("fb");
  const rows = [
    { i: 5, focus: "Pas", a: 82, b: 83 },
    { i: 8, focus: "Şut", a: 81, b: 82 },
    { i: 2, focus: "Savunma", a: 83, b: 83 },
  ];
  return (
    <div className={`glass ${s.panel}`}>
      {rows.map((r) => (
        <div key={r.i} className={s.train} data-up={r.b > r.a || undefined}>
          <div><b>{c.xi[r.i][0]}</b><span>{r.focus}</span></div>
          <span className={s.bar} aria-hidden><i style={{ transform: `scaleX(${r.b / 100})` }} /></span>
          <strong>{r.b}</strong>
          <em>{r.b > r.a ? "+1" : ""}</em>
        </div>
      ))}
    </div>
  );
}

function Spy() {
  const c = club("gs");
  return (
    <div className={`glass ${s.panel}`}>
      <div className={s.spyHead}>
        <CrestMark club={c} size={52} />
        <div><b>{c.name}</b><span>Bu akşamki rakibin</span></div>
        <strong>4-2-3-1</strong>
      </div>
      <dl className={s.spy}>
        <div><dt>Mentalite</dt><dd>Hücumcu</dd></div>
        <div><dt>Pres</dt><dd>Yoğun</dd></div>
        <div><dt>Tempo</dt><dd>Hızlı</dd></div>
      </dl>
    </div>
  );
}

function MatchNight() {
  const lines = [
    { m: 58, t: "Planladığın değişiklik: taze kanat oyuncusu sahada.", k: "sub" },
    { m: 67, t: "Sarı kart. Hakem bu akşam sert.", k: "card" },
    { m: 74, t: "Gol! Ortaya ikinci direkte dokundu.", k: "goal" },
    { m: 88, t: "Kaleci uzandı, üç puan ellerinde.", k: "save" },
  ];
  return (
    <div className={`glass ${s.panel}`}>
      <ul className={s.lines}>
        {lines.map((l) => (
          <li key={l.m} data-kind={l.k}><b>{l.m}&apos;</b><span>{l.t}</span></li>
        ))}
      </ul>
    </div>
  );
}

export const DAY_STEPS: DayStep[] = [
  { time: "09:00", title: "Pazara Bak", panel: <Market />,
    text: "Satılmayan ilan altı saatte bir %8 ucuzlar. İlana hemen gir ya da açık artırmada bekle." },
  { time: "13:30", title: "Antrenmanı Ayarla", panel: <Training />,
    text: "Her oyuncuya çalışacağı özelliği sen seçersin. Gençler hızlı gelişir." },
  { time: "18:45", title: "Rakibi İzlet", panel: <Spy />,
    text: "Casusun rakibin dizilişini, ayarlarını ve sahaya süreceği on biri getirir." },
  { time: "21:00", title: "Maç Saati", panel: <MatchNight />,
    text: "Haftanın bütün maçları aynı anda başlar, anlatım dakika dakika akar." },
];
