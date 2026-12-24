"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { Check, CircleAlert, Plus } from "lucide-react";
import { SectionTitle } from "@/components/layout/section-title";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { RollingNumber } from "@/components/ui/rolling-number";
import { useToast } from "@/components/ui/toast";
import { teamPower } from "@/lib/engine/power";
import { familiarity, FORMATION_KEYS, FORMATIONS, freshness, slotFit, slotRating } from "@/lib/formations";
import { autoLineup, isAvailable } from "@/lib/lineup";
import { roleName, roleNames } from "@/lib/role-names";
import { TACTIC_DIALS, TACTIC_STYLES, type TacticDial } from "@/lib/tactics";
import type { Formation } from "@/types";
import { saveTactic } from "./actions";
import { Presets } from "./presets";
import { openPreset, ratingAt, readDraft, reseat, settle, styleOf, swap, unanswered, valueLine, writeDraft } from "./sheet";
import type { Draft, Preset, Spot, TacticPlayer, View } from "./sheet";
import { useStored, writeStored } from "./stored";
import { SubPlan } from "./sub-plan";
import s from "./tactic.module.css";

type TacticUiProps = {
  clubId: string;
  club: KitClub;
  squad: TacticPlayer[];
  /** Kulübün kayıtlı taktiği. */
  saved: Draft;
  presets: Array<Preset | null>;
  /** Sunucunun saati: kimin iyileştiğine iki taraf da aynı ana göre karar verir. */
  now: Date;
};

const lower = (t: string) => t[0].toLocaleLowerCase("tr") + t.slice(1);
const upper = (t: string) => t[0].toLocaleUpperCase("tr") + t.slice(1);
const byRating = (role: string) => (a: TacticPlayer, b: TacticPlayer) => slotRating(b, role) - slotRating(a, role);

/** "sakat, 6 gün" ya da "cezalı, 1 maç" */
const absence = (p: TacticPlayer) =>
  [p.status === "suspended" ? "cezalı" : "sakat", p.outFor].filter(Boolean).join(", ");

/** Çıkanı seçilmemiş değişiklik kaydedilmez, fark da sayılmaz. */
const withoutBlanks = (sheet: Draft): Draft => ({ ...sheet, plan: sheet.plan.filter((item) => item.outId) });

/** Sahada yer dar: uzun adın ilk adı baş harfe iner, telefonda düşer. */
function PitchName({ name }: { name: string }) {
  const [first, ...rest] = name.split(" ");
  if (name.length <= 10 || rest.length === 0) return name;
  return <><i>{first[0]}. </i>{rest.join(" ")}</>;
}

const TABS = [
  { key: "bench", label: "Yedekler" },
  { key: "dials", label: "Oyun Planı" },
  { key: "subs", label: "Değişiklikler" },
] as const;

export default function TacticUi({ clubId, club, squad, saved, presets, now }: TacticUiProps) {
  const key = `ef.tactic.${clubId}`;
  const stored = useStored(key);
  const kept = useMemo(() => settle(saved, squad, now), [saved, squad, now]);
  const { view, sheet } = useMemo(() => {
    const draft = readDraft(stored);
    return draft ? settle(draft, squad, now) : kept;
  }, [stored, kept, squad, now]);
  const complete = withoutBlanks(sheet);
  const dirty = writeDraft(complete) !== writeDraft(withoutBlanks(kept.sheet));

  // Kaydedilen ya da elle eski hâline dönen taslak bekletilmez.
  useEffect(() => {
    if (stored !== null && writeDraft(sheet) === writeDraft(kept.sheet)) writeStored(key, null);
  }, [key, stored, sheet, kept]);

  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("bench");
  const [selected, setSelected] = useState<Spot | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const [atBench, setAtBench] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [dial, setDial] = useState<TacticDial | null>(null);
  /** Bu ziyarette bir şey değişti; değişmediyse taslak önceki ziyaretten kalmadır. */
  const [touched, setTouched] = useState(false);
  const [undo, setUndo] = useState<{ note: string; stored: string | null } | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const field = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  /** Bakıp vazgeçilen dizilişin on biri: dönünce herkes bırakıldığı yerde. */
  const arranged = useRef(new Map<Formation, string[]>());

  const { formation, dials } = sheet;
  const slots = FORMATIONS[formation];
  const starting = new Set(view.starters.map((p) => p.id));
  const benched = new Set(view.bench.map((p) => p.id));
  const role = typeof selected === "number" ? slots[selected].r : null;
  const order = role ? byRating(role) : () => 0;
  const home = squad.filter((p) => isAvailable(p, now) && !starting.has(p.id) && !benched.has(p.id));
  const absent = squad.filter((p) => !isAvailable(p, now));
  /** Yeri kendisinin ama bugün oynayamayan oyuncular. */
  const covered = sheet.lineup.xi.flatMap((id, i) => {
    const owner = absent.find((p) => p.id === id);
    return owner ? [{ slot: i, owner, standIn: view.slots[i] }] : [];
  });
  const power = powerOf(view, sheet);
  const outOfPlace = view.slots.filter((p, i) => p && slotFit(p, slots[i].r) < 2).length;
  const style = styleOf(sheet);

  /** `note` geri alınabilen toplu değişikliktir; elle yapılan tek adım not bırakmaz. */
  const change = (next: Draft, note?: string) => {
    setUndo(note ? { note, stored } : null);
    setSelected(null);
    setTouched(true);
    writeStored(key, writeDraft(next));
  };
  const turnTo = (next: Formation, from: Draft): Draft => {
    if (next === formation) return from;
    arranged.current.set(formation, sheet.lineup.xi);
    const before = arranged.current.get(next);
    const turned = reseat(from, squad, next);
    const sameMen = before && [...before].sort().join() === [...sheet.lineup.xi].sort().join();
    return sameMen ? { ...turned, lineup: { ...turned.lineup, xi: before } } : turned;
  };
  const bestEleven = () => {
    const { xi } = autoLineup(squad, formation, now);
    if (xi.join() === sheet.lineup.xi.join()) toast({ icon: <Check size={18} />, title: "En İyi On Bir Zaten Sahada" });
    else change({ ...sheet, lineup: { ...sheet.lineup, xi } }, "En iyi on bir dizildi.");
  };

  const listOf = (spot: Spot) => (typeof spot === "number" ? "pitch" : benched.has(spot) ? "bench" : "home");
  /** Aynı listedeki iki yedeğin yer değiştirmesi bir şey değiştirmez. */
  const canSwap = (a: Spot, b: Spot) => a !== b && (typeof b === "number" || listOf(a) !== listOf(b));
  const exchange = (a: Spot, b: Spot) => {
    change(swap(sheet, view, a, b));
    // Telefonda yedekler sahanın altında: sonucu görmesi için geri çık.
    if (typeof a === "number" && (field.current?.getBoundingClientRect().bottom ?? 0) < 200) field.current?.scrollIntoView();
  };
  const tap = (spot: Spot) => {
    if (selected !== null && canSwap(selected, spot)) return exchange(selected, spot);
    setSelected(selected === spot ? null : spot);
    if (typeof spot === "number") {
      setAtBench(false);
      setTab("bench"); // Yerine geçecek olan orada.
    }
  };
  /** Dokunmak ile sürüklemek aynı yere varır; saha ve listeler aynı kuralla çalışır. */
  const spotProps = (spot: Spot, filled = true) => ({
    onClick: () => tap(spot),
    draggable: filled,
    "data-over": over === spot || undefined,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(spot));
      setSelected(spot);
    },
    onDragEnd: () => {
      setSelected(null);
      setOver(null);
    },
    onDragOver: (e: DragEvent) => {
      if (selected === null || !canSwap(selected, spot)) return;
      e.preventDefault();
      if (over !== spot) setOver(spot);
    },
    onDragLeave: () => setOver((v) => (v === spot ? null : v)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      if (selected !== null && canSwap(selected, spot)) exchange(selected, spot);
    },
  });

  const save = () =>
    startTransition(async () => {
      const { lineup, plan } = complete;
      const res = await saveTactic({ formation, dials, xi: lineup.xi, bench: lineup.bench, plan }).catch(unanswered);
      if (!res.ok) {
        toast({ icon: <CircleAlert size={18} />, title: "Kaydedilemedi", body: res.error, accent: "var(--danger)" });
        return;
      }
      setUndo(null);
      toast({ icon: <Check size={18} />, title: "Taktik Kaydedildi", body: "Sıradaki maçta uygulanır.", accent: "var(--emerald)" });
    });
  const saveButton = (
    <button type="button" className="btn btn-primary" disabled={pending} onClick={save}>
      {pending ? "Kaydediliyor…" : "Taktiği Kaydet"}
    </button>
  );

  const rows = (men: TacticPlayer[]) => (
    <ul className={s.benchList}>
      {[...men].sort(order).map((p) => (
        <li key={p.id}>
          <button
            type="button"
            className={s.benchRow}
            aria-pressed={selected === p.id}
            data-unfit={(role && slotFit(p, role) === 0) || undefined}
            {...spotProps(p.id)}
          >
            <PlayerLine player={p} club={club} note={p.fitness < 75 ? `Yorgun, kondisyonu ${p.fitness}` : roleNames(p.role, p.secondaryRoles)} />
            {/* Bir yer seçiliyken: genel gücü değil, orada kaç ettiği. */}
            <strong>{role ? ratingAt(p, role) : p.overall}</strong>
          </button>
        </li>
      ))}
    </ul>
  );

  const picked = typeof selected === "number" ? view.slots[selected] : squad.find((p) => p.id === selected);
  const docked = selected !== null || undo !== null || dirty;

  return (
    <div className="page">
      <SectionTitle
        sub="Oyuncuya dokun, sonra yerine geçecek olana."
        right={
          <>
            <button type="button" className="btn btn-ghost" aria-haspopup="dialog" onClick={() => setPresetsOpen(true)}>
              Kayıtlar
            </button>
            {dirty ? (
              <span className={s.headSave}>{saveButton}</span>
            ) : (
              <span className={s.state}>{saved.lineup.xi.some(Boolean) ? "Kaydedildi" : "Otomatik Diziliyor"}</span>
            )}
          </>
        }
      />

      <div className={s.layout} data-docked={docked || undefined}>
        <section ref={field} className={s.field} aria-label="Saha">
          <div className={s.shape} role="group" aria-label="Diziliş">
            {FORMATION_KEYS.map((f) => (
              <button key={f} type="button" aria-pressed={formation === f} onClick={() => f !== formation && change(turnTo(f, sheet))}>
                {f}
              </button>
            ))}
          </div>
          <div className={s.pitch}>
            <div className="tactic-turf">
              <PitchLines />
              {slots.map((slot, i) => {
                const p = view.slots[i];
                const owner = covered.find((c) => c.slot === i)?.owner;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`tactic-slot ${s.slot}`}
                    data-on={selected === i || undefined}
                    data-fit={p ? slotFit(p, slot.r) : undefined}
                    data-tired={(p && freshness(p.fitness) < 1 && ratingAt(p, slot.r) < p.overall) || undefined}
                    aria-label={`${roleName(slot.r)}: ${p ? `${p.name}, ${ratingAt(p, slot.r)}, kondisyonu ${p.fitness}` : "boş"}${owner ? `. ${owner.name} ${absence(owner)}` : ""}`}
                    style={{ ["--x" as string]: slot.x, ["--y" as string]: slot.y, ["--i" as string]: i }}
                    {...spotProps(i, p !== null)}
                  >
                    <PitchPlayer player={p} role={slot.r} club={club} />
                  </button>
                );
              })}
            </div>
          </div>
          <Power power={power} outOfPlace={outOfPlace} />
          {covered.length > 0 && (
            <ul className={s.covered}>
              {covered.map(({ slot, owner, standIn }) => (
                <li key={slot}>
                  {owner.name} {absence(owner)}. {standIn ? `Yerine ${standIn.name} oynar.` : "Yerine oynayacak kimse yok."}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section ref={panel} className={`glass ${s.panel}`} aria-label="Hazırlık">
          <div className={s.tabs} role="tablist" aria-label="Hazırlık">
            {TABS.map(({ key: k, label }) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>

          <div className={s.body} role="tabpanel">
            {tab === "bench" && (
              <>
                <button type="button" className="btn btn-ghost" onClick={bestEleven}>En İyi On Biri Diz</button>
                <Group
                  title="Maç Kadrosu"
                  action={
                    sheet.lineup.benchPicked && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label="Maç kadrosunu otomatik seç"
                        onClick={() => change({ ...sheet, lineup: { ...sheet.lineup, bench: [], benchPicked: false } })}
                      >
                        Otomatik Seç
                      </button>
                    )
                  }
                >
                  {!view.bench.some((p) => p.position === "GK") && <p className={s.hint}>Yedek kaleci yok.</p>}
                  {rows(view.bench)}
                </Group>
                {home.length > 0 && <Group title="Evde Kalanlar">{rows(home)}</Group>}
                {absent.length > 0 && (
                  <Group title="Oynayamayanlar">
                    <ul className={s.benchList}>
                      {absent.map((p) => (
                        <li key={p.id} className={s.benchRow}>
                          <PlayerLine player={p} club={club} note={upper(absence(p))} />
                        </li>
                      ))}
                    </ul>
                  </Group>
                )}
              </>
            )}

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
                      if (st) change(turnTo(st.formation as Formation, { ...sheet, dials: { ...st.dials } }), `${st.label} kuruldu.`);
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
                      setDial(d);
                      change({ ...sheet, dials: { ...dials, [d.key]: n } });
                    }}
                  />
                ))}
                <p className={s.effect} aria-live="polite">
                  {dial ? (
                    <><b>{dial.label}</b> arttıkça {lower(dial.gain)}. Bedeli: {lower(dial.cost)}.</>
                  ) : (
                    style?.blurb ?? `Yorgunluk +${Math.round(power.fatigue)}, kart riski ×${power.cardRisk.toFixed(2).replace(".", ",")}.`
                  )}
                </p>
              </div>
            )}

            {tab === "subs" && (
              <SubPlan sheet={sheet} view={view} squad={squad} onChange={(plan) => change({ ...sheet, plan })} />
            )}
          </div>
        </section>
      </div>

      {presetsOpen && (
        <Presets
          presets={presets}
          sheet={sheet}
          onOpen={(preset, name) => {
            setPresetsOpen(false);
            change(openPreset(sheet, squad, preset), `${name} açıldı.`);
          }}
          onClose={() => setPresetsOpen(false)}
        />
      )}

      {selected !== null ? (
        <div className={s.dock} role="status">
          <span>
            {typeof selected === "string"
              ? `${picked?.name} kimin yerine girsin?`
              : picked && role
                ? `${valueLine(picked, role)}, kondisyonu ${picked.fitness}. Yerine kim geçsin?`
                : `${roleName(slots[selected].r)} boş. Oraya kim geçsin?`}
          </span>
          {typeof selected === "number" && !atBench && (
            <button
              type="button"
              className={`btn ${s.toBench}`}
              onClick={() => {
                setAtBench(true);
                panel.current?.scrollIntoView();
              }}
            >
              Yedekler
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>Vazgeç</button>
        </div>
      ) : (
        docked && (
          <div className={s.dock} role="status" data-save={(!undo && touched) || undefined}>
            <span>{undo ? undo.note : touched ? "Değişiklikler kaydedilmedi." : "Kaydedilmemiş değişikliklerin duruyor."}</span>
            {(undo || !touched) && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={pending}
                onClick={() => {
                  writeStored(key, undo ? undo.stored : null);
                  setUndo(null);
                }}
              >
                {undo ? "Geri Al" : "Vazgeç"}
              </button>
            )}
            {dirty && <span className={s.dockSave}>{saveButton}</span>}
          </div>
        )
      )}
    </div>
  );
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.group} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

function PlayerLine({ player, club, note }: { player: TacticPlayer; club: KitClub; note: string }) {
  return (
    <>
      <Shirt club={club} number={player.jerseyNumber ?? undefined} size={38} keeper={player.position === "GK"} />
      <span>
        <b>{player.name}</b>
        <small>{note}</small>
      </span>
    </>
  );
}

function PitchPlayer({ player, role, club }: { player: TacticPlayer | null; role: string; club: KitClub }) {
  if (!player) {
    return (
      <>
        <span className={s.empty}><Plus size={18} aria-hidden /></span>
        <span className={s.plate}><strong>{roleName(role)}</strong></span>
      </>
    );
  }
  return (
    <>
      <span className={s.kit}>
        <Shirt club={club} number={player.jerseyNumber ?? undefined} size={56} keeper={role === "GK"} className={s.shirt} />
      </span>
      <span className={s.plate} title={player.name}>
        <strong><PitchName name={player.name} /></strong>
        <small>{ratingAt(player, role)}</small>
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
function powerOf(view: View, { formation, dials }: Draft) {
  const eleven = view.slots.flatMap((p, i) => {
    const role = FORMATIONS[formation][i].r;
    return p ? [{ ...p, role, familiarity: familiarity(p, role) }] : [];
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
