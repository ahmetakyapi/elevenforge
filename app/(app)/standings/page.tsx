import Link from "next/link";
import { PageHeader } from "@/components/craft/page-header";
import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { ChevronRight, ListOrdered } from "lucide-react";
import { Crest } from "@/components/ui/primitives";
import { requireLeagueContext } from "@/lib/session";
import { loadDashboardData } from "@/lib/queries/dashboard";
import { PROMOTION_SLOTS } from "@/lib/jobs/promotion";

export const dynamic = "force-dynamic";

const FORM_TINT: Record<"W" | "D" | "L", string> = {
  W: "var(--emerald)",
  D: "var(--muted)",
  L: "var(--danger)",
};

// The row data is engine-side W/D/L; the screen speaks Turkish, like the
// dashboard's form strip: Galibiyet / Beraberlik / Mağlubiyet.
const FORM_LETTER: Record<"W" | "D" | "L", string> = { W: "G", D: "B", L: "M" };

type PodiumRow = {
  clubId: string;
  name: string;
  shortName: string;
  color: string;
  color2: string;
  pts: number;
  w: number;
  gf: number;
  ga: number;
  isMe?: boolean;
};

/*
 * İlk üç, tablonun üstünde kürsüde: lider ortada ve yüksekte, ikinci solda,
 * üçüncü sağda. Kulübün kendi rengi kartın tepesinden ışık olarak iner;
 * liderle arayı puan farkı söyler. Tablo aynı bilgiyi satır olarak verir —
 * bu, sayfanın boş üst yarısını "ligde neler oluyor"un tek bakışına çevirir.
 */
function Podium({ rows, leaderPts }: { rows: PodiumRow[]; leaderPts: number }) {
  if (rows.length < 3) return null;
  const order = [rows[1], rows[0], rows[2]];
  const place = [2, 1, 3];
  return (
    <div className="podium" aria-label="İlk üç">
      {order.map((r, i) => (
        <Link
          key={r.clubId}
          href={`/club/${r.clubId}`}
          className="podium-step"
          data-place={place[i]}
          data-is-me={r.isMe || undefined}
          style={{ ["--club" as string]: r.color, ["--club-2" as string]: r.color2 }}
        >
          <span className="podium-rank t-mono" aria-hidden>{place[i]}</span>
          <Crest
            clubId={r.clubId}
            size={place[i] === 1 ? 64 : 52}
            club={{ color: r.color, color2: r.color2, short: r.shortName }}
          />
          <span className="podium-name">{r.name}</span>
          <span className="podium-pts t-mono">
            {r.pts}
            <small> puan</small>
          </span>
          <span className="t-caption">
            {place[i] === 1
              ? `${r.w} galibiyet · ${r.gf - r.ga >= 0 ? "+" : ""}${r.gf - r.ga} averaj`
              : `Liderin ${leaderPts - r.pts} puan gerisinde`}
          </span>
        </Link>
      ))}
    </div>
  );
}

export default async function StandingsPage() {
  const ctx = await requireLeagueContext();
  const d = await loadDashboardData(ctx);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "20px 28px 60px" }}>
      <LiveRefresh intervalMs={45000} />
      <PageHeader
        tone="var(--accent)"
        icon={<ListOrdered size={24} strokeWidth={1.6} />}
        title={<>{d.leagueInfo.name}</>}
        sub={
          <>
            Sezon {d.leagueInfo.seasonNumber} · Hafta {d.leagueInfo.weekNumber} ·{" "}
            {d.division.name}, {d.division.size} takım ·{" "}
            {d.leagueInfo.memberCount} insan + {d.leagueInfo.botCount} bot
          </>
        }
      />

      <Podium rows={d.standings.slice(0, 3)} leaderPts={d.standings[0]?.pts ?? 0} />

      <div
        data-dense-table
        data-dense-table-xwide
        data-reveal-rows
        style={{
          background: "var(--panel)",
          border: "1px solid var(--border)",
          borderRadius: 14,
          // clip, not hidden: hidden is a scroll container, and the rows'
          // view() reveal would bind to it instead of the page.
          overflow: "clip",
          boxShadow: "var(--shadow-md), var(--shadow-inset)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "32px 32px minmax(0, 1fr) repeat(7, 44px) 110px 16px",
            gap: 6,
            padding: "12px 14px",
            background: "color-mix(in oklab, var(--panel-2) 60%, transparent)",
            borderBottom: "1px solid var(--border)",
            fontSize: 12,
            color: "var(--muted)",
            fontWeight: 600,
          }}
        >
          <span>#</span>
          <span></span>
          <span>Takım</span>
          <span style={{ textAlign: "center" }}>O</span>
          <span style={{ textAlign: "center" }}>G</span>
          <span style={{ textAlign: "center" }}>B</span>
          <span style={{ textAlign: "center" }}>M</span>
          <span style={{ textAlign: "center" }}>A</span>
          <span style={{ textAlign: "center" }}>Y</span>
          <span style={{ textAlign: "center", color: "var(--text)" }}>P</span>
          <span style={{ textAlign: "center" }}>Form</span>
        </div>
        {d.standings.map((row, i) => {
          const rank = i + 1;
          // These bands were fixed at "top 4" and "14th or worse", written when
          // the top flight held 16 clubs and there was nowhere to be relegated
          // to. A division is 18 now and there are two of them, so the zones
          // are derived: the second tier promotes its top PROMOTION_SLOTS
          // rather than qualifying anyone for Europe, and the drop zone is
          // always the bottom PROMOTION_SLOTS of whatever size the table is.
          const isTopFlight = d.division.number === 1;
          const promo = isTopFlight ? rank <= 4 : rank <= PROMOTION_SLOTS;
          const releg = isTopFlight && rank > d.standings.length - PROMOTION_SLOTS;
          return (
            <Link
              key={row.clubId}
              href={`/club/${row.clubId}`}
              className="standings-row row-sweep"
              data-is-me={row.isMe || undefined}
              data-zone={promo ? "up" : releg ? "down" : undefined}
              style={{
                display: "grid",
                gridTemplateColumns:
                  "32px 32px minmax(0, 1fr) repeat(7, 44px) 110px 16px",
                gap: 6,
                padding: "10px 14px",
                alignItems: "center",
                borderBottom: i === d.standings.length - 1 ? "none" : "1px solid var(--border)",
                background: row.isMe
                  ? "color-mix(in oklab, var(--accent) 12%, transparent)"
                  : i % 2 === 0
                    ? "color-mix(in oklab, var(--panel-2) 45%, transparent)"
                    : "transparent",
                position: "relative",
                transition: "background var(--t-fast) var(--ease)",
                cursor: "pointer",
                textDecoration: "none",
                color: "var(--text)",
              }}
            >
              <span
                className="t-mono"
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: promo
                    ? "var(--emerald)"
                    : releg
                      ? "var(--danger)"
                      : "var(--text)",
                  textAlign: "center",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 26,
                  height: 26,
                  borderRadius: 6,
                  background: promo
                    ? "color-mix(in oklab, var(--emerald) 12%, transparent)"
                    : releg
                      ? "color-mix(in oklab, var(--danger) 12%, transparent)"
                      : "transparent",
                }}
              >
                {rank}
              </span>
              <Crest
                clubId={row.clubId}
                size={26}
                club={{ color: row.color, color2: row.color2, short: row.shortName }}
              />
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 0,
                  overflow: "hidden",
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {row.name}
                </span>
                {row.isMe && (
                  <span
                    style={{
                      fontSize: 11.5,
                      padding: "1px 6px",
                      borderRadius: 3,
                      background: "color-mix(in oklab, var(--accent) 30%, transparent)",
                      color: "var(--accent)",
                      fontWeight: 700,
                    }}
                  >
                    Sen
                  </span>
                )}
              </div>
              <Cell value={row.p} />
              <Cell value={row.w} c="var(--emerald)" />
              <Cell value={row.d} c="var(--muted)" />
              <Cell value={row.l} c="var(--danger)" />
              <Cell value={row.gf} />
              <Cell value={row.ga} />
              <Cell
                value={row.pts}
                c="var(--text)"
                w={700}
              />
              <div style={{ display: "flex", gap: 3, justifyContent: "center" }}>
                {row.form.length === 0 ? (
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>—</span>
                ) : (
                  row.form.map((r, j) => (
                    <span
                      key={j}
                      style={{
                        width: 17,
                        height: 17,
                        borderRadius: 3,
                        background: `color-mix(in oklab, ${FORM_TINT[r]} 28%, transparent)`,
                        color: FORM_TINT[r],
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {FORM_LETTER[r]}
                    </span>
                  ))
                )}
              </div>
              <ChevronRight
                size={13}
                strokeWidth={1.8}
                style={{ color: "var(--muted-2)", justifySelf: "end" }}
              />
            </Link>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 14,
          display: "flex",
          gap: 14,
          flexWrap: "wrap",
          fontSize: 12,
          color: "var(--muted)",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--emerald)" }} />
          {d.division.number === 1
            ? "1-4: Sezon sonu para ödülü"
            : `1-${PROMOTION_SLOTS}: Süper Lig'e yükselme`}
        </span>
        {d.division.number === 1 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--danger)" }} />
            {`${d.standings.length - PROMOTION_SLOTS + 1}-${d.standings.length}: Küme düşme bölgesi`}
          </span>
        )}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ChevronRight size={11} strokeWidth={2} />
          Kadrosunu görmek için bir takıma dokun
        </span>
      </div>
    </div>
  );
}

function Cell({
  value,
  c = "var(--text)",
  w = 500,
}: {
  value: number;
  c?: string;
  w?: number;
}) {
  return (
    <span
      className="t-mono"
      style={{ fontSize: 13, color: c, fontWeight: w, textAlign: "center" }}
    >
      {value}
    </span>
  );
}
