"use client";

import { useMemo, useRef, useState, useTransition, type DragEvent } from "react";
import { Bandage, Check, ChevronDown, CircleAlert, Plus, RotateCw } from "lucide-react";
import { SectionTitle } from "@/components/layout/section-title";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { RollingNumber } from "@/components/ui/rolling-number";
import { useToast } from "@/components/ui/toast";
import { roleName, roleNames } from "@/lib/role-names";
import type { Formation, Player } from "@/types";
import { Dialog } from "../dashboard/dialog";
import { TACTIC_DIALS, TACTIC_KEYS, TACTIC_STYLES, type TacticDial, type TacticKey } from "@/lib/tactics";
import { familiarity } from "@/lib/formations";
import { teamPower, type PowerPlayer } from "@/lib/engine/power";
import { loadTacticPreset, saveSubPlan, saveTacticPreset, type TacticPreset } from "./actions";
import { assignStarters, FORMATION_KEYS, FORMATIONS, rated, ratingAt, slotScore, startersFromSaved } from "./formations";
import { saveLineup } from "./lineup-actions";
import { filledSubs, SubPlan, threeSubs, type Sub } from "./sub-plan";
import s from "./tactic.module.css";

export type TacticUiProps = {
  club: KitClub;
  squad: Player[];
  initial: { formation: Formation } & Record<TacticKey, number>;
  presets: Array<TacticPreset | null>;
  subPlan: Sub[];
  /** Teknik direktörün kayıtlı kadrosu (clubs.lineup_json). */
  savedXi: string[];
  savedBench: string[];
};

const PRESETS = ["A", "B", "C", "D", "E", "F", "G"] as const;
const lower = (t: string) => t[0].toLocaleLowerCase("tr") + t.slice(1);
const idOf = (p: Player) => p.id ?? p.n;
const idsOf = (list: Array<Player | null>) => list.map((p) => (p ? idOf(p) : null));

/** Sahada yer dar: uzun adın ilk adı baş harfe iner, telefonda düşer. */
function PitchName({ name }: { name: string }) {
  const [first, ...rest] = name.split(" ");
  if (name.length <= 10 || rest.length === 0) return name;
  return <><i>{first[0]}. </i>{rest.join(" ")}</>;
}

/** Taşınan ya da seçilen oyuncu: sahadaki bir yer ya da yedekteki biri. */
type Pick = { type: "pitch"; slot: number } | { type: "bench"; id: string };

const TABS = [
  { key: "bench", label: "Yedekler" },
  { key: "dials", label: "Oyun Planı" },
  { key: "subs", label: "Değişiklikler" },
] as const;

export default function TacticUi({ club, squad, initial, presets, subPlan, savedXi, savedBench }: TacticUiProps) {
  const [formation, setFormation] = useState<Formation>(initial.formation);
  /* Yedi ayrı state değil tek kayıt: sekizinci ayar eklendiğinde onu unutan
     yer, ayarın üstüne sessizce nötr değer yazmasın. */
  const [dials, setDials] = useState<Record<TacticKey, number>>(() =>
    Object.fromEntries(TACTIC_KEYS.map((k) => [k, initial[k]])) as Record<TacticKey, number>,
  );
  const [preset, setPreset] = useState(0);
  const [presetState, setPresetState] = useState(presets);
  /* Kadro kimliklerle tutulur, oyuncu nesnesi her çizimde `squad`dan okunur:
     sunucudan taze veri gelince dizilen on bir bozulmaz.

     Eskiden bir effect ilk açılışta da çalışıp kayıtlı on biri otomatik
     seçimle eziyordu; kaydedilen kadro ekrana hiç gelmiyordu. Otomatik seçim
     artık yalnız diziliş GERÇEKTEN değişince çalışır. */
  const [xi, setXi] = useState<Array<string | null>>(() =>
    idsOf(startersFromSaved(squad, initial.formation, savedXi)),
  );
  const [dirty, setDirty] = useState(false);
  const [subs, setSubs] = useState<Sub[]>(() => threeSubs(subPlan));
  const [subsDirty, setSubsDirty] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("bench");
  const [atBench, setAtBench] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [selected, setSelected] = useState<Pick | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const field = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);

  const slots = FORMATIONS[formation];
  const starters = useMemo(() => {
    const byId = new Map(squad.map((p) => [idOf(p), p]));
    return xi.map((id) => (id ? (byId.get(id) ?? null) : null));
  }, [squad, xi]);

  // Yeri seçilen biri varsa oraya en uygun yedekler üste gelir.
  const slotRole = selected?.type === "pitch" ? slots[selected.slot].r : null;
  const bench = useMemo(() => {
    const inXi = new Set(xi);
    const order = (p: Player) => {
      const i = savedBench.indexOf(idOf(p));
      return i === -1 ? Infinity : i;
    };
    return squad
      .filter((p) => p.status !== "injured" && p.status !== "suspended" && !inXi.has(idOf(p)))
      .sort((a, b) => {
        const [x, y] = [order(a), order(b)];
        return x === y ? b.ovr - a.ovr : x - y;
      });
  }, [squad, xi, savedBench]);

  const power = useMemo(() => powerOf(starters, dials, formation), [starters, dials, formation]);
  const [touched, setTouched] = useState<TacticKey | null>(null);
  const touchedDial = TACTIC_DIALS.find((d) => d.key === touched);
  const benchView = slotRole ? [...bench].sort((a, b) => ratingAt(b, slotRole) - ratingAt(a, slotRole)) : bench;
  const outOfPlace = starters.filter((p, i) => p && slotScore(p, slots[i].r) < 2).length;

  const changeFormation = (next: Formation) => {
    if (next === formation) return;
    setFormation(next);
    setXi(idsOf(assignStarters(squad, next)));
    setSelected(null);
    setDirty(true);
  };

  /** Tıklama ile sürükleme aynı yere varır: `from`, `slot`a yerleşir. */
  const place = (from: Pick, slot: number) => {
    setSelected(null);
    if (from.type === "pitch" && from.slot === slot) return;
    setXi((prev) => {
      const next = [...prev];
      if (from.type === "bench") next[slot] = from.id;
      else [next[from.slot], next[slot]] = [next[slot], next[from.slot]];
      return next;
    });
    setDirty(true);
  };

  const onPitchClick = (slot: number) => {
    if (selected) place(selected, slot);
    else {
      setSelected({ type: "pitch", slot });
      setAtBench(false);
      setTab("bench"); // Yerine geçecek olan orada.
    }
  };
  const onBenchClick = (id: string) => {
    if (selected?.type === "pitch") {
      place({ type: "bench", id }, selected.slot);
      // Telefonda yedekler sahanın altında: sonucu görmesi için geri çık.
      if ((field.current?.getBoundingClientRect().bottom ?? 0) < 200) field.current?.scrollIntoView();
    } else setSelected(selected?.type === "bench" && selected.id === id ? null : { type: "bench", id });
  };

  const dragProps = (from: Pick) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", JSON.stringify(from));
      setSelected(from);
    },
    onDragEnd: () => {
      setSelected(null);
      setOver(null);
    },
  });

  const load = (i: number) => {
    setPreset(i);
    setPresetsOpen(false);
    // Boş yuva seçmek, taktiği oraya kaydetmeye hazırlanmaktır.
    if (!presetState[i]) setDirty(true);
    if (!presetState[i]) return;
    startTransition(async () => {
      const res = await loadTacticPreset(i);
      if (!res.ok) {
        toast({ icon: <CircleAlert size={18} />, title: "Taktik Yüklenemedi", body: res.error, accent: "var(--danger)" });
        return;
      }
      const p = res.preset;
      changeFormation(p.formation);
      setDials(Object.fromEntries(TACTIC_KEYS.map((k) => [k, p[k] ?? 2])) as Record<TacticKey, number>);
      toast({ icon: <RotateCw size={18} />, title: `${PRESETS[i]} Taktiği Yüklendi`, body: p.formation, accent: "var(--cyan)" });
    });
  };

  /** Tek kayıt: dizilen on bir, oyun planı ve maç içi değişiklikler. */
  const save = () => {
    startTransition(async () => {
      const plan = filledSubs(subs);
      const res = await saveTacticPreset({ slot: preset, formation, ...dials });
      const lineup = await saveLineup({
        xi: xi.map((id) => id ?? ""),
        bench: bench.map(idOf).slice(0, 9),
      });
      const sub = subsDirty ? await saveSubPlan({ subs: plan }) : { ok: true as const };
      if (res.ok) {
        setPresetState((prev) => prev.map((p, i) => (i === preset ? { formation, ...dials } : p)));
      }
      const failed = [res, lineup, sub].find((r) => !r.ok);
      if (failed && !failed.ok) {
        toast({ icon: <CircleAlert size={18} />, title: "Kaydedilemedi", body: failed.error, accent: "var(--danger)" });
        return;
      }
      setDirty(false);
      setSubsDirty(false);
      toast({
        icon: <Check size={18} />,
        title: "Taktik Kaydedildi",
        body: `Sıradaki maçta uygulanır${plan.length ? `, ${plan.length} değişiklik planlı` : ""}.`,
        accent: "var(--emerald)",
      });
    });
  };

  const unsaved = dirty || subsDirty;
  const picked = selected?.type === "bench" ? squad.find((p) => idOf(p) === selected.id) : null;

  const style = TACTIC_STYLES.find(
    (st) => formation === st.formation && TACTIC_KEYS.every((k) => dials[k] === st.dials[k]),
  );

  return (
    <div className="page">
      <SectionTitle
        sub="Oyuncuya dokun, sonra yerine geçecek olana."
        right={
          <>
            <button type="button" className="btn btn-ghost" aria-haspopup="dialog" onClick={() => setPresetsOpen(true)}>
              Kayıt {PRESETS[preset]} <ChevronDown size={16} strokeWidth={1.8} aria-hidden />
            </button>
            <button type="button" className={`btn btn-primary ${s.save}`} disabled={pending || !unsaved} onClick={save}>
              {pending ? "Kaydediliyor…" : unsaved ? "Taktiği Kaydet" : "Kaydedildi"}
            </button>
          </>
        }
      />

      <div className={s.layout}>
        <section ref={field} className={s.field} aria-label="Saha">
          <div className={s.shape} role="group" aria-label="Diziliş">
            {FORMATION_KEYS.map((f) => (
              <button key={f} type="button" aria-pressed={formation === f} onClick={() => changeFormation(f)}>
                {f}
              </button>
            ))}
          </div>
          <div className={s.pitch}>
            <div className={`tactic-turf ${s.turf}`}>
              <PitchLines />
              {slots.map((slot, i) => {
                const player = starters[i];
                return (
                  <button
                    key={i}
                    type="button"
                    className={`tactic-slot ${s.slot}`}
                    data-on={(selected?.type === "pitch" && selected.slot === i) || undefined}
                    data-over={over === i || undefined}
                    data-target={(selected && !(selected.type === "pitch" && selected.slot === i)) || undefined}
                    data-fit={player ? slotScore(player, slot.r) : undefined}
                    aria-label={`${roleName(slot.r)}: ${player ? `${player.n}, ${player.ovr}` : "boş"}`}
                    style={{ ["--x" as string]: slot.x, ["--y" as string]: slot.y, ["--i" as string]: i }}
                    onClick={() => onPitchClick(i)}
                    {...(player ? dragProps({ type: "pitch", slot: i }) : {})}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (over !== i) setOver(i);
                    }}
                    onDragLeave={() => setOver((v) => (v === i ? null : v))}
                    onDrop={(e) => {
                      e.preventDefault();
                      setOver(null);
                      if (selected) place(selected, i);
                    }}
                  >
                    <PitchPlayer player={player} role={slot.r} club={club} />
                  </button>
                );
              })}
            </div>
          </div>
          <Power power={power} outOfPlace={outOfPlace} />
        </section>

        <section ref={panel} className={`glass ${s.panel}`} aria-label="Hazırlık">
          <div className={s.tabs} role="tablist" aria-label="Hazırlık">
            {TABS.map(({ key, label }) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          <div className={s.body} role="tabpanel">
            {tab === "bench" &&
              (bench.length === 0 ? (
                <p className={s.none}>Oynayabilecek herkes sahada.</p>
              ) : (
                <ul className={s.benchList}>
                  {benchView.map((p) => {
                    const id = idOf(p);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          className={s.benchRow}
                          aria-pressed={selected?.type === "bench" && selected.id === id}
                          data-unfit={(slotRole && slotScore(p, slotRole) === 0) || undefined}
                          onClick={() => onBenchClick(id)}
                          {...dragProps({ type: "bench", id })}
                        >
                          <Shirt club={club} number={p.num} size={38} keeper={p.pos === "GK"} />
                          <span>
                            <b>{p.n}</b>
                            <small>{(p.fit ?? 100) < 75 ? `Yorgun, kondisyonu ${p.fit}` : roleNames(p.role, p.secondaryRoles)}</small>
                          </span>
                          {/* Bir yer seçiliyken: genel gücü değil, orada kaç ettiği. */}
                          <strong>{slotRole ? ratingAt(p, slotRole) : p.ovr}</strong>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ))}

            {tab === "dials" && (
              <div className={s.dials}>
                {/* Yedi ayar isteyene derinlik; istemeyene tek seçimle
                    tutarlı bir kurulum. */}
                <label className={s.style}>
                  <span>Hazır Plan</span>
                  <select
                    className="input"
                    value={style?.id ?? ""}
                    onChange={(e) => {
                      const st = TACTIC_STYLES.find((x) => x.id === e.target.value);
                      if (!st) return;
                      changeFormation(st.formation as Formation);
                      setDials({ ...st.dials });
                      setDirty(true);
                    }}
                  >
                    {!style && <option value="">Kendi Planın</option>}
                    {TACTIC_STYLES.map((st) => (
                      <option key={st.id} value={st.id}>{st.label}</option>
                    ))}
                  </select>
                </label>
                {TACTIC_DIALS.map((d) => (
                  <DialControl
                    key={d.key}
                    dial={d}
                    value={dials[d.key]}
                    onChange={(n) => {
                      setDials((prev) => ({ ...prev, [d.key]: n }));
                      setTouched(d.key);
                      setDirty(true);
                    }}
                  />
                ))}
                <p className={s.effect} aria-live="polite">
                  {touchedDial ? (
                    <><b>{touchedDial.label}</b> arttıkça {lower(touchedDial.gain)}. Bedeli: {lower(touchedDial.cost)}.</>
                  ) : (
                    style?.blurb ?? `Yorgunluk +${Math.round(power.fatigue)}, kart riski ×${power.cardRisk.toFixed(2).replace(".", ",")}.`
                  )}
                </p>
              </div>
            )}

            {tab === "subs" && (
              <SubPlan
                squad={squad}
                starterIds={xi}
                subs={subs}
                onChange={(next) => {
                  setSubs(next);
                  setSubsDirty(true);
                }}
              />
            )}
          </div>
        </section>
      </div>

      {presetsOpen && (
        <Dialog
          title="Kayıtlı Taktikler"
          sub="Dolu kaydı açınca dizilişi ve planı gelir. Kaydettiğinde seçili kaydın üstüne yazılır."
          onClose={() => setPresetsOpen(false)}
        >
          <ul className={s.presets}>
            {PRESETS.map((l, i) => (
              <li key={l}>
                <button type="button" aria-pressed={preset === i} onClick={() => load(i)}>
                  <b>{l}</b>
                  <span>{presetState[i]?.formation ?? "Boş"}</span>
                  {preset === i && <Check size={18} strokeWidth={2} aria-label="Seçili" />}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}

      {selected && (
        <div className={s.dock} role="status">
          <span>
            {selected.type === "pitch" ? (
              <><b>{starters[selected.slot]?.n ?? roleName(slots[selected.slot].r)}</b> yerine kim geçsin?</>
            ) : (
              <><b>{picked?.n}</b> kimin yerine girsin?</>
            )}
          </span>
          {selected.type === "pitch" && !atBench && (
            <button type="button" className={`btn btn-sm ${s.toBench}`} onClick={() => {
                setAtBench(true);
                panel.current?.scrollIntoView();
              }}>Yedekler</button>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelected(null)}>Vazgeç</button>
        </div>
      )}
    </div>
  );
}

function PitchPlayer({ player, role, club }: { player: Player | null; role: string; club: KitClub }) {
  if (!player) {
    return (
      <>
        <span className={s.empty}><Plus size={18} aria-hidden /></span>
        <span className={s.plate}><strong>{roleName(role)}</strong></span>
      </>
    );
  }
  const out = player.status === "injured" || player.status === "suspended";
  return (
    <>
      <span className={s.kit}>
        <Shirt club={club} number={player.num} size={56} keeper={role === "GK"} className={s.shirt} />
        {out && <span className={s.out} title="Sakat ya da cezalı"><Bandage size={12} aria-hidden /></span>}
      </span>
      <span className={s.plate} title={player.n}>
        <strong><PitchName name={player.n} /></strong>
        <small>{slotScore(player, role) < 2 ? ratingAt(player, role) : player.ovr}</small>
      </span>
    </>
  );
}

/** Tam saha çizgileri; ilk açılışta bir kez çizilir (craft.css § 14). */
function PitchLines() {
  return (
    <svg className="tactic-lines" width="100%" height="100%" viewBox="0 0 600 800" preserveAspectRatio="none" aria-hidden>
      <g fill="none">
        <rect pathLength="1" x="20" y="20" width="560" height="760" />
        <line pathLength="1" x1="20" y1="400" x2="580" y2="400" />
        <circle pathLength="1" cx="300" cy="400" r="70" />
        <rect pathLength="1" x="140" y="20" width="320" height="150" />
        <rect pathLength="1" x="220" y="20" width="160" height="60" />
        <path pathLength="1" d="M240 170 A70 70 0 0 0 360 170" />
        <rect pathLength="1" x="140" y="630" width="320" height="150" />
        <rect pathLength="1" x="220" y="720" width="160" height="60" />
        <path pathLength="1" d="M240 630 A70 70 0 0 1 360 630" />
        <path pathLength="1" d="M20 34 A14 14 0 0 0 34 20" />
        <path pathLength="1" d="M566 20 A14 14 0 0 0 580 34" />
        <path pathLength="1" d="M20 766 A14 14 0 0 1 34 780" />
        <path pathLength="1" d="M566 780 A14 14 0 0 1 580 766" />
      </g>
      <g className="spots">
        <circle cx="300" cy="400" r="3.5" />
        <circle cx="300" cy="130" r="3" />
        <circle cx="300" cy="670" r="3" />
      </g>
    </svg>
  );
}

/** Tek ayar: adı, seçili adımı ve beş basamak. Kazancı ile bedeli altta yazar. */
function DialControl({ dial, value, onChange }: { dial: TacticDial; value: number; onChange: (n: number) => void }) {
  return (
    <div className={s.dial}>
      <h3>{dial.label}</h3>
      <output>{dial.steps[value]}</output>
      <div className={s.track} role="radiogroup" aria-label={dial.label}>
        {dial.steps.map((step, i) => (
          <button
            key={step}
            type="button"
            role="radio"
            aria-checked={i === value}
            aria-label={step}
            title={step}
            tabIndex={i === value ? 0 : -1}
            data-fill={i <= value || undefined}
            onClick={() => onChange(i)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const next = Math.max(0, Math.min(4, value + step));
              onChange(next);
              (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Bu on bir, bu ayarlarla her bölgede kaç eder? Yaklaşık değil, maç motorunun
 * kendi modeli (lib/engine/power.ts). Ev avantajı sıfır: kurulumun kendi gücü.
 */
function powerOf(starters: Array<Player | null>, dials: Record<TacticKey, number>, formation: Formation) {
  const eleven: PowerPlayer[] = starters.flatMap((p, i) => {
    if (!p) return [];
    const role = FORMATIONS[formation][i].r;
    const r = rated(p);
    return [{ ...r, role, familiarity: familiarity(r, role), morale: p.mor ?? 3 }];
  });
  return teamPower(eleven, { formation, ...dials }, 0);
}

function Power({ power, outOfPlace }: { power: ReturnType<typeof powerOf>; outOfPlace: number }) {
  return (
    <dl className={s.power}>
      {([["Savunma", power.defense], ["Orta Saha", power.midfield], ["Hücum", power.attack]] as const).map(([label, v]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd><RollingNumber value={String(Math.round(v))} /></dd>
        </div>
      ))}
      {outOfPlace > 0 && <p>{outOfPlace} oyuncu kendi mevkisinde değil</p>}
    </dl>
  );
}
