"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { Crest, EmptyState, GlassCard } from "@/components/ui/primitives";
import type { MatchReplayData, NextFixturePreview } from "@/lib/queries/match";
import { NextMatchCountdown } from "../dashboard/next-match-countdown";
import { MatchReplay } from "./replay";
import { MatchdayBackdrop } from "../dashboard/matchday-art";

/*
 * Skor karosu. Sonuç açılmadan "?" taşıyan boş bir tabela karosudur; açılınca
 * karo yeni değerle yeniden bağlanır (key) ve tabeladaki gibi yukarıdan
 * aşağı döner. Kazanan taraf yeşil yanar, kaybeden söner.
 */
function ScoreTile({
  value,
  tone,
  delay = 0,
}: {
  value: number | null;
  tone: "win" | "lose" | "draw";
  delay?: number;
}) {
  return (
    <span
      key={value === null ? "hidden" : `v${value}`}
      className="score-tile t-mono"
      data-match-score
      data-tone={value === null ? "hidden" : tone}
      style={{ animationDelay: `${delay}ms` }}
    >
      {value === null ? "?" : value}
    </span>
  );
}

/* Topla oynama: iki kulübün rengiyle, tabelanın alt kenarı boyunca. Skoru
   açık etmez, maçın nasıl geçtiğini sezdirir. */
function PossessionStrip({
  home,
  away,
  homeColor,
  awayColor,
}: {
  home: number;
  away: number;
  homeColor: string;
  awayColor: string;
}) {
  const total = home + away || 1;
  return (
    <div
      className="possession-strip"
      role="img"
      aria-label={`Topla oynama: ev sahibi yüzde ${home}, deplasman yüzde ${away}`}
      style={{
        ["--home" as string]: homeColor,
        ["--away" as string]: awayColor,
        ["--split" as string]: `${(home / total) * 100}%`,
      }}
    />
  );
}

type StatsTab = "feed" | "stats";

export default function MatchUi({
  match,
  next = null,
}: {
  match: MatchReplayData;
  next?: NextFixturePreview;
}) {
  const [tab, setTab] = useState<StatsTab>("feed");
  /*
    Do not spoil the result.

    The scoreboard prints the final score at 72px and the summary lists every
    goal with its minute — directly above and beside a replay whose whole
    purpose is to reveal them one at a time. Watching it was pointless: you
    already knew.

    So the score and the goal list stay hidden until the replay gets there,
    and a button reveals them for anyone who just wants the result. Reduced
    motion, skipping to the end and reaching full time all reveal it, so
    nobody is ever stuck looking at a hidden score they cannot open.
  */
  const [revealed, setRevealed] = useState(false);
  const reveal = useCallback(() => setRevealed(true), []);

  if (!match) {
    return (
      <div style={{ maxWidth: 720, margin: "64px auto", padding: "0 24px" }}>
        <h1 className="sr-only">Maç</h1>
        <GlassCard pad={0} hover={false} className="glass-hero">
          {next ? (
            <NextFixtureCard next={next} />
          ) : (
            <EmptyState
              Icon={PlayCircle}
              title="Henüz Maç Oynanmadı"
              description="Takımının ilk maçı henüz oynanmadı. Maç oynandığında canlı anlatım burada başlar."
              tint="var(--emerald)"
              action={
                <Link
                  href="/dashboard"
                  className="btn btn-primary"
                  style={{ textDecoration: "none" }}
                >
                  Ana Sayfaya Dön
                </Link>
              }
            />
          )}
        </GlassCard>
      </div>
    );
  }

  const isDerby = match.homeClubCity === match.awayClubCity;

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "16px 24px" }}>
      {/* The scoreboard is the visual title; this names the page for screen
          readers without giving away the score. */}
      <h1 className="sr-only">
        Maç Raporu: {match.homeClubName} – {match.awayClubName}
      </h1>
      {/* Scoreboard — dramatic full-bleed treatment with giant score,
          80px crests, and winner-highlighting via color weight. */}
      {(() => {
        const homeWon = revealed && match.homeScore > match.awayScore;
        const awayWon = revealed && match.awayScore > match.homeScore;
        return (
          <GlassCard
            pad={0}
            hover={false}
            data-match-scoreboard
            className="glass-hero"
            style={{
              overflow: "hidden",
              position: "relative",
              marginBottom: 16,
            }}
          >
            <MatchdayBackdrop
              home={match.homeClubCrest.color}
              away={match.awayClubCrest.color}
              centered
            />
            <div
              style={{
                position: "relative",
                padding: "28px 28px 22px",
                display: "grid",
                gridTemplateColumns: "1fr 280px 1fr",
                alignItems: "center",
                gap: 20,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <Crest clubId={match.homeClubId} size={80} club={match.homeClubCrest} />
                <div>
                  <div
                    className="t-h2"
                    style={{ color: homeWon ? "var(--text)" : "var(--text-2)", opacity: awayWon ? 0.75 : 1 }}
                  >
                    {match.homeClubName}
                  </div>
                  <div className="t-caption" style={{ marginTop: 2 }}>
                    Ev sahibi · <span className="t-mono">%{match.stats.possessionHome}</span>
                  </div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                  <ScoreTile
                    value={revealed ? match.homeScore : null}
                    tone={homeWon ? "win" : awayWon ? "lose" : "draw"}
                  />
                  <span style={{ fontSize: 28, color: "var(--muted-2)", fontWeight: 300 }}>–</span>
                  <ScoreTile
                    value={revealed ? match.awayScore : null}
                    tone={awayWon ? "win" : homeWon ? "lose" : "draw"}
                    delay={90}
                  />
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 4,
                    flexWrap: "wrap",
                    justifyContent: "center",
                  }}
                >
                  <span className="t-label">
                    Hafta {match.weekNumber} · Sezon {match.seasonNumber}
                  </span>
                  {isDerby && (
                    <span className="chip chip-gold chip-sm">Derbi</span>
                  )}
                </div>
                <div className="t-caption" style={{ fontSize: 12 }}>
                  {/* Formatted on the server in the league's timezone. A
                      bare toLocaleDateString here produced one string during
                      SSR (Vercel runs at UTC) and a different one on
                      hydration — a guaranteed mismatch, and three hours wrong
                      for Turkish players. */}
                  {match.playedAtLabel}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  justifyContent: "flex-end",
                }}
              >
                <div style={{ textAlign: "right" }}>
                  <div
                    className="t-h2"
                    style={{ color: awayWon ? "var(--text)" : "var(--text-2)", opacity: homeWon ? 0.75 : 1 }}
                  >
                    {match.awayClubName}
                  </div>
                  <div className="t-caption" style={{ marginTop: 2 }}>
                    Deplasman · <span className="t-mono">%{match.stats.possessionAway}</span>
                  </div>
                </div>
                <Crest clubId={match.awayClubId} size={80} club={match.awayClubCrest} />
              </div>
            </div>
            <PossessionStrip
              home={match.stats.possessionHome}
              away={match.stats.possessionAway}
              homeColor={match.homeClubCrest.color}
              awayColor={match.awayClubCrest.color}
            />
          </GlassCard>
        );
      })()}

      <div
        data-match-body
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) 360px",
          gap: 16,
        }}
      >
        {/* The match, played back — see ./replay.tsx for why it plays
            rather than printing. */}
        <GlassCard
          pad={0}
          hover={false}
          data-match-commentary
          style={{
            overflow: "hidden",
            maxHeight: "calc(100vh - 260px)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <MatchReplay
            onReveal={reveal}
            events={match.events}
            homeClubName={match.homeClubName}
            awayClubName={match.awayClubName}
            homeShort={match.homeClubCrest.short}
            awayShort={match.awayClubCrest.short}
          />
        </GlassCard>

        {/* Stats drawer */}
        <GlassCard
          pad={0}
          hover={false}
          data-match-stats
          style={{ overflow: "hidden", alignSelf: "start" }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              gap: 4,
            }}
          >
            {(
              [
                ["feed", "Özet"],
                ["stats", "İstatistik"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                className={`chip ${tab === k ? "active" : ""}`}
                onClick={() => setTab(k)}
                style={{ cursor: "pointer" }}
              >
                {l}
              </button>
            ))}
          </div>
          <div style={{ padding: 16 }}>
            {tab === "feed" && (
              <FeedTab match={match} revealed={revealed} onReveal={reveal} />
            )}
            {tab === "stats" && <StatsPanel match={match} />}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

function FeedTab({
  match,
  revealed,
  onReveal,
}: {
  match: NonNullable<MatchReplayData>;
  revealed: boolean;
  onReveal: () => void;
}) {
  const goalEvents = match.events.filter((e) => e.type === "goal");
  const cardEvents = match.events.filter((e) => e.type === "card");

  // The goal list is the scoreline in another form: minute, club, minute,
  // club. Printing it beside a replay that is still at 13' hands over the
  // result the replay is in the middle of telling.
  if (!revealed) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <span className="t-label">Taraftar Enerjisi</span>
        <div className="t-mono" style={{ fontSize: 32, color: "var(--gold)" }}>
          {Math.round(match.stats.crowdEnergy)}
        </div>
        <p className="t-caption" style={{ fontSize: 12, lineHeight: 1.6, margin: 0 }}>
          Maç devam ediyor. Goller ve kartlar anlatım oraya geldikçe burada
          listelenecek.
        </p>
        <button type="button" className="btn btn-outline btn-sm" onClick={onReveal}>
          Sonucu Göster
        </button>
      </div>
    );
  }

  return (
    <div>
      <span className="t-label">Taraftar Enerjisi</span>
      <div
        className="t-mono"
        style={{
          fontSize: 32,
          color: "var(--gold)",
          marginTop: 10,
          marginBottom: 4,
        }}
      >
        {Math.round(match.stats.crowdEnergy)}
      </div>
      <div style={{ marginTop: 16 }}>
        <span className="t-label">Goller</span>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginTop: 10,
          }}
        >
          {goalEvents.map((c, i) => (
            <div
              key={`g-${i}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
              }}
            >
              <span
                className="t-mono"
                style={{ fontSize: 12, color: "var(--muted)", minWidth: 24 }}
              >
                {c.minute}&apos;
              </span>
              <span>⚽</span>
              <span className="t-caption" style={{ flex: 1 }}>
                {c.side === "home"
                  ? match.homeClubName
                  : match.awayClubName}
              </span>
            </div>
          ))}
          {goalEvents.length === 0 && (
            <div className="t-small" style={{ color: "var(--muted)" }}>
              Gol yok.
            </div>
          )}
        </div>
        <span className="t-label" style={{ marginTop: 12, display: "block" }}>
          Kartlar
        </span>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginTop: 10,
          }}
        >
          {cardEvents.map((c, i) => (
            <div
              key={`c-${i}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
              }}
            >
              <span
                className="t-mono"
                style={{ fontSize: 12, color: "var(--muted)", minWidth: 24 }}
              >
                {c.minute}&apos;
              </span>
              <span>{c.icon}</span>
              <span className="t-caption" style={{ flex: 1 }}>
                {c.side === "home"
                  ? match.homeClubName
                  : match.awayClubName}
              </span>
            </div>
          ))}
          {cardEvents.length === 0 && (
            <div className="t-small" style={{ color: "var(--muted)" }}>
              Kart yok.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatsPanel({ match }: { match: NonNullable<MatchReplayData> }) {
  const stats: Array<[string, number, number, boolean?]> = [
    ["Topla oynama", match.stats.possessionHome, match.stats.possessionAway, true],
    ["Şut", match.stats.shotsHome, match.stats.shotsAway],
    ["İsabetli şut", match.stats.shotsOnHome, match.stats.shotsOnAway],
    ["Korner", match.stats.cornersHome, match.stats.cornersAway],
    ["Kart", match.stats.cardsHome, match.stats.cardsAway],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* xG first, because it is the one number that says whether the
          scoreline was deserved — which is what a manager actually wants to
          know after a 1-0 that felt like a 4-0. Decimal, so it gets its own
          row rather than being forced into the integer bars below. */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 10px",
          borderRadius: 10,
          background: "var(--panel-2)",
          border: "1px solid var(--border)",
        }}
      >
        <span
          className="t-mono"
          style={{
            fontSize: 14,
            fontWeight: 700,
            color:
              match.stats.xgHome > match.stats.xgAway
                ? "var(--emerald)"
                : "var(--text)",
          }}
        >
          {match.stats.xgHome.toFixed(1)}
        </span>
        <span className="t-label">
          Beklenen Gol
        </span>
        <span
          className="t-mono"
          style={{
            fontSize: 14,
            fontWeight: 700,
            color:
              match.stats.xgAway > match.stats.xgHome
                ? "var(--emerald)"
                : "var(--text)",
          }}
        >
          {match.stats.xgAway.toFixed(1)}
        </span>
      </div>

      {stats.map(([l, h, a, pct]) => (
        <div key={l}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 4,
            }}
          >
            <span
              className="t-mono"
              style={{
                fontSize: 13,
                color: h > a ? "var(--emerald)" : "var(--text)",
              }}
            >
              {h}
              {pct ? "%" : ""}
            </span>
            <span className="t-caption" style={{ fontSize: 12 }}>
              {l}
            </span>
            <span
              className="t-mono"
              style={{
                fontSize: 13,
                color: a > h ? "var(--emerald)" : "var(--text)",
              }}
            >
              {a}
              {pct ? "%" : ""}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              height: 4,
              borderRadius: 2,
              overflow: "hidden",
              background: "var(--border)",
            }}
          >
            <div style={{ flex: h, background: "var(--indigo)" }} />
            <div style={{ width: 1, background: "var(--bg)" }} />
            <div style={{ flex: a, background: "var(--emerald)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Before the first whistle: who, where and when — and the one useful thing
 * to do meanwhile, which is set the line-up.
 */
function NextFixtureCard({ next }: { next: NonNullable<NextFixturePreview> }) {
  const side = (
    clubId: string,
    name: string,
    crest: NonNullable<NextFixturePreview>["homeClubCrest"],
  ) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        minWidth: 0,
        flex: 1,
      }}
    >
      <Crest clubId={clubId} size={64} club={crest} />
      <span className="t-h4" style={{ textAlign: "center", textWrap: "balance" }}>
        {name}
      </span>
    </div>
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
        padding: "40px 24px",
        textAlign: "center",
      }}
    >
      <div className="t-h2" style={{ textWrap: "balance" }}>
        Sıradaki Maçın
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          width: "100%",
          maxWidth: 460,
        }}
      >
        {side(next.homeClubId, next.homeClubName, next.homeClubCrest)}
        <span
          className="t-mono"
          style={{ fontSize: 22, fontWeight: 700, color: "var(--muted-2)" }}
        >
          vs
        </span>
        {side(next.awayClubId, next.awayClubName, next.awayClubCrest)}
      </div>
      <div className="t-small" style={{ color: "var(--text-2)" }}>
        {next.weekNumber}. Hafta · {next.isHome ? "İç Saha" : "Deplasman"} ·{" "}
        {next.scheduledAtLabel}
      </div>
      <NextMatchCountdown scheduledAtMs={next.scheduledAtMs} />
      <p
        className="t-small"
        style={{ color: "var(--muted)", maxWidth: 380, margin: 0 }}
      >
        Maç oynandığında canlı anlatım burada başlar. O zamana kadar ilk
        11&apos;ini ve taktiğini hazırlayabilirsin.
      </p>
      <Link
        href="/tactic"
        className="btn btn-primary"
        style={{ textDecoration: "none" }}
      >
        Taktik Hazırla
      </Link>
    </div>
  );
}
