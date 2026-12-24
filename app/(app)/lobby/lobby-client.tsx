"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, Ticket, TriangleAlert } from "lucide-react";
import { CrestMark, Shirt } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { switchLeagueAction } from "@/app/(app)/switch-league-action";
import { deriveShortName, fmtEUR } from "@/lib/utils";
import { InviteChip } from "../dashboard/invite-chip";
import { TimeSelect } from "../league-settings/time-select";
import settings from "../league-settings/settings.module.css";
import { createNewLeague, joinByInvite, previewInvite } from "./actions";
import s from "./lobby.module.css";

export type LobbyLeagueRow = {
  clubId: string;
  clubName: string;
  clubShort: string;
  clubColor: string;
  clubColor2: string;
  leagueId: string;
  leagueName: string;
  seasonNumber: number;
  weekNumber: number;
  seasonLength: number;
  matchTime: string;
  inviteCode: string;
  humanCount: number;
  botCount: number;
};

type Mode = null | "create" | "join";
type CreatorKit = { color: string; color2: string };

export function LobbyClient({
  leagues,
  creatorKit,
}: {
  leagues: LobbyLeagueRow[];
  /** Ligi kuranın devraldığı kulübün renkleri (squad-packs, ilk paket). */
  creatorKit: CreatorKit;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const router = useRouter();
  const enter = () => router.push("/dashboard");
  if (mode === "create")
    return <CreateLeague kit={creatorKit} onDone={enter} onBack={() => setMode(null)} />;
  if (mode === "join") return <JoinFlow onJoined={enter} onBack={() => setMode(null)} />;
  return <LobbyEntry setMode={setMode} leagues={leagues} />;
}

function LobbyEntry({
  setMode,
  leagues,
}: {
  setMode: (m: Mode) => void;
  leagues: LobbyLeagueRow[];
}) {
  const has = leagues.length > 0;
  return (
    <div className="page">
      <h1 className={s.title}>{has ? "Liglerin" : "Ligine Başla"}</h1>
      {has ? (
        <div className={`glass ${s.leagues}`}>
          {leagues.map((row, i) => (
            <LeagueCard key={row.leagueId} row={row} primary={i === 0} />
          ))}
        </div>
      ) : (
        <p className={s.sub}>Kendi ligini kurup arkadaşlarını çağır ya da sana gelen kodla onlarınkine gir.</p>
      )}
      {has && <h2 className={s.h2}>Yeni Bir Lig</h2>}
      <div className={`glass ${s.choices}`}>
        <button type="button" className={s.choice} onClick={() => setMode("create")}>
          <Plus size={22} strokeWidth={1.6} aria-hidden />
          <span>
            <b>Yeni Lig Kur</b>
            36 kulüp hazır, arkadaşların bot kulüpleri devralır.
          </span>
          <ChevronRight size={18} strokeWidth={1.6} aria-hidden />
        </button>
        <button type="button" className={s.choice} onClick={() => setMode("join")}>
          <Ticket size={22} strokeWidth={1.6} aria-hidden />
          <span>
            <b>Kodla Katıl</b>
            Altı haneli kodu gir, boştaki kulüplerden birini seç.
          </span>
          <ChevronRight size={18} strokeWidth={1.6} aria-hidden />
        </button>
      </div>
    </div>
  );
}

function LeagueCard({ row, primary }: { row: LobbyLeagueRow; primary: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const club = { color: row.clubColor, color2: row.clubColor2, short: row.clubShort };

  const open = () =>
    startTransition(async () => {
      const res = await switchLeagueAction({ leagueId: row.leagueId });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Lig açılamadı",
          body: res.error ?? "Birazdan yeniden dene.",
          accent: "var(--danger)",
        });
        return;
      }
      router.push("/dashboard");
    });

  return (
    <article className={s.league}>
      <Shirt club={club} size={64} />
      <div>
        <h3 className={s.leagueName}>{row.leagueName}</h3>
        <p className={s.leagueMeta}>
          {row.clubName}, {row.weekNumber}. hafta, {row.humanCount} menajer
        </p>
      </div>
      <button type="button" className={`btn ${primary ? "btn-primary" : ""}`} onClick={open} disabled={pending}>
        {pending ? "Açılıyor…" : "Devam Et"}
      </button>
    </article>
  );
}

function BackButton({ onClick, label = "Geri" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className={`btn btn-ghost ${s.back}`} onClick={onClick}>
      <ChevronLeft size={17} strokeWidth={1.8} /> {label}
    </button>
  );
}

/**
 * Lig kurma: tek ekran. Ad kulübün adıdır, ligin adı ondan türer
 * (createStarterLeague: "<kulüp> Ligi"); forma ve arma yazdıkça değişir.
 */
function CreateLeague({
  kit,
  onDone,
  onBack,
}: {
  kit: CreatorKit;
  onDone: () => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("");
  const [time, setTime] = useState("21:00");
  const [manualAdvance, setManualAdvance] = useState(true);
  const [code, setCode] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const clean = name.trim();
  const ready = clean.length >= 2;
  const club = { ...kit, short: clean ? deriveShortName(clean) : "" };

  const create = () => {
    if (!ready || pending) return;
    startTransition(async () => {
      const res = await createNewLeague({
        teamName: clean,
        matchTime: time,
        manualAdvanceEnabled: manualAdvance,
      });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Lig kurulamadı",
          body: res.error,
          accent: "var(--danger)",
        });
        return;
      }
      setCode(res.inviteCode);
    });
  };

  if (code) {
    return (
      <div className="page">
        <div className={`${s.narrow} ${s.done}`}>
          <Shirt club={club} size={150} />
          <h1 className={s.title}>{clean} Ligi Kuruldu</h1>
          <p className={s.sub}>Bu kodu arkadaşlarına gönder. Her giren bir bot kulübü devralır.</p>
          <div className={s.code} role="img" aria-label={`Davet kodu ${code}`}>
            {[...code].map((ch, i) => (
              <span key={i} className={s.slot}>
                {ch}
              </span>
            ))}
          </div>
          <InviteChip code={code} bare />
          <div className={s.doneActions}>
            <button type="button" className="btn btn-primary" onClick={onDone}>
              Kulübüne Git
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="page"
      onSubmit={(e) => {
        e.preventDefault();
        create();
      }}
    >
      <BackButton onClick={onBack} />
      <h1 className={s.title}>Yeni Lig Kur</h1>
      <p className={s.sub}>18 takımlı Süper Lig&apos;de başlarsın. Sezon 34 hafta, yanında kupa.</p>
      <div className={s.create}>
        <div className={`glass ${s.form}`} data-no-reveal>
          <div className={s.row} data-stack>
            <label htmlFor="team-name">Kulübünün Adı</label>
            <input
              id="team-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örneğin Moda Spor"
              maxLength={28}
              autoComplete="off"
              autoFocus
            />
          </div>
          <div className={s.row}>
            <div>
              <h2 className={s.label}>Maç Saati</h2>
              <p className={s.hint}>Maçlar her gün bu saatte oynanır.</p>
            </div>
            <TimeSelect value={time} onChange={setTime} />
          </div>
          <div className={s.row} data-inline>
            <div>
              <h2 id="manual-advance" className={s.label}>Haftayı Elle Oynat</h2>
              <p className={s.hint}>Saati beklemeden sıradaki haftayı oynatabilirsin.</p>
            </div>
            <button
              type="button"
              role="switch"
              className={settings.switch}
              aria-checked={manualAdvance}
              aria-labelledby="manual-advance"
              onClick={() => setManualAdvance((v) => !v)}
            />
          </div>
        </div>
        <div className={`glass ${s.preview}`} aria-hidden>
          <div className={s.kit}>
            <Shirt club={club} size={176} />
            <CrestMark club={club} size={72} />
          </div>
          <b>{clean || "Kulübün"}</b>
          <span>{clean ? `${clean} Ligi` : "Adını yaz, arman oluşsun"}</span>
        </div>
      </div>
      <div className={s.next}>
        <p>Saati ve oynatma yetkisini sonra Lig Ayarları&apos;ndan değiştirebilirsin.</p>
        <button type="submit" className="btn btn-primary" disabled={!ready || pending}>
          {pending ? "Kulüpler Hazırlanıyor…" : "Ligi Kur"}
        </button>
      </div>
    </form>
  );
}

/**
 * Katılma iki adımdır: önce ligi bul, sonra kim olacağını seç. Kulüp sezonun
 * tamamını belirler; sunucunun rastgele vermesi yerine menajer karar verir.
 */
function JoinFlow({ onBack, onJoined }: { onBack: () => void; onJoined: () => void }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  type Preview = Extract<Awaited<ReturnType<typeof previewInvite>>, { ok: true }>;
  const [preview, setPreview] = useState<Preview | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const lookup = () => {
    if (code.length < 4 || pending) return;
    setErr(null);
    startTransition(async () => {
      const res = await previewInvite({ inviteCode: code });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setPreview(res);
      setChosen(res.clubs[0]?.id ?? null);
    });
  };

  const join = () => {
    if (!chosen || pending) return;
    startTransition(async () => {
      const res = await joinByInvite({
        inviteCode: code,
        clubId: chosen,
        teamName: teamName.trim() || undefined,
      });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Katılamadın",
          body: res.error,
          accent: "var(--danger)",
        });
        // Seçerken kulübü başkası almış olabilir; eski liste ekranda kalmasın.
        const again = await previewInvite({ inviteCode: code });
        if (again.ok) {
          setPreview(again);
          setChosen(again.clubs[0]?.id ?? null);
        } else {
          setPreview(null);
          setErr(again.error);
        }
        return;
      }
      toast({
        icon: <Check size={18} />,
        title: "Lige katıldın",
        body: "Kulüp senin. Kadroyu incelemekle başla.",
        accent: "var(--emerald)",
      });
      onJoined();
    });
  };

  if (!preview) {
    return (
      <form
        className="page"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <div className={s.narrow}>
          <BackButton onClick={onBack} />
          <h1 className={s.title}>Davet Kodunu Gir</h1>
          <p className={s.sub}>Ligi kuran, kodu ana sayfasında ya da Lig Ayarları&apos;nda bulur.</p>
          <div className={s.code} data-error={err ? "" : undefined}>
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/\s/g, ""));
                setErr(null);
              }}
              maxLength={6}
              aria-label="Davet kodu"
              aria-invalid={!!err}
              aria-describedby="code-error"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
            />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className={s.slot} data-active={i === Math.min(code.length, 5) || undefined} aria-hidden>
                {code[i]}
              </span>
            ))}
          </div>
          <p id="code-error" className={s.error} role="alert">
            {err}
          </p>
          <button type="submit" className={`btn btn-primary ${s.wide}`} disabled={pending || code.length < 4}>
            {pending ? "Aranıyor…" : "Ligi Bul"}
          </button>
        </div>
      </form>
    );
  }

  const { league, clubs: available } = preview;
  const tiers = [1, 2]
    .map((d) => ({ division: d, list: available.filter((c) => c.division === d) }))
    .filter((g) => g.list.length > 0);
  const pick = available.find((c) => c.id === chosen);

  return (
    <form
      className="page"
      onSubmit={(e) => {
        e.preventDefault();
        join();
      }}
    >
      <BackButton
        label="Kodu Değiştir"
        onClick={() => {
          setPreview(null);
          setErr(null);
        }}
      />
      <h1 className={s.title}>Kulübünü Seç</h1>
      <p className={s.sub}>
        {league.name}, Sezon {league.seasonNumber}, Hafta {league.weekNumber}/{league.seasonLength}. Seçimini sonradan
        değiştiremezsin.
      </p>
      <div className={s.clubs} role="radiogroup" aria-label="Kulüp">
        {tiers.map(({ division, list }) => (
          <section key={division}>
            <h2 className={s.tier}>
              {division === 1 ? "Süper Lig" : "1. Lig"} <small>{list.length} kulüp boşta</small>
            </h2>
            <div className={s.grid}>
              {list.map((c) => {
                const kit = { color: c.color, color2: c.color2, short: c.shortName };
                return (
                  <label key={c.id} className={s.club}>
                    <input type="radio" name="club" checked={chosen === c.id} onChange={() => setChosen(c.id)} />
                    <Shirt club={kit} size={60} />
                    <span>
                      <span className={s.clubName}>{c.name}</span>
                      <span className={s.clubInfo}>
                        <br />
                        {c.expectation}
                        {c.starName && (
                          <>
                            <br />
                            Yıldızı {c.starName}
                          </>
                        )}
                      </span>
                    </span>
                    <span className={s.power} title="Kadronun ortalama gücü ve kasası">
                      {c.avgOverall.toLocaleString("tr-TR")}
                      <small>{fmtEUR(c.budgetEur)}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {pick && (
        <div className={s.confirm}>
          <CrestMark club={{ color: pick.color, color2: pick.color2, short: pick.shortName }} size={46} />
          <div>
            <b>{pick.name}</b>
            <span>Maçlar her gün saat {league.matchTime}</span>
          </div>
          <input
            className="input"
            placeholder="Yeni ad (istersen)"
            aria-label="Kulübe yeni ad ver, istersen boş bırak"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            maxLength={28}
          />
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Katılıyor…" : "Bu Kulübü Al"}
          </button>
        </div>
      )}
    </form>
  );
}
