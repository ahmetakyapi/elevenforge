"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, Compass, Gavel, SlidersHorizontal } from "lucide-react";
import { CrestMark, Shirt } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { durationTr } from "@/lib/time-words";
import { POS_FULL, fmtEUR } from "@/lib/utils";
import type { Position } from "@/types";
import type { CrestLookup, TransferListingView, TransferPageData } from "@/lib/queries/transfer";
import { Dialog } from "../dashboard/dialog";
import { buyListing } from "./actions";
import { placeBid, withdrawBid } from "./bid-actions";
import { nationName, roleName } from "./labels";
import { ListingExtraActions } from "./listing-extra-actions";
import { RangeField } from "./range";
import s from "./transfer.module.css";

type SortKey = "new" | "price-asc" | "price-desc" | "ovr" | "age" | "deal";
type PosFilter = Position | "ALL";
type AttrKey = "pace" | "shooting" | "passing" | "defending" | "physical" | "goalkeeping";

const SORTS: Array<[SortKey, string]> = [
  ["new", "Yeni Eklenenler"],
  ["ovr", "En Güçlüler"],
  ["deal", "En Uygun Fiyatlılar"],
  ["price-asc", "Önce Ucuzlar"],
  ["price-desc", "Önce Pahalılar"],
  ["age", "En Gençler"],
];

/** A listing nobody owns wears training grey, not some club's colours. */
const NO_CLUB = { color: "#5b6678", color2: "#8b96a8", short: "" };

const ATTRS: Array<[AttrKey, string]> = [
  ["pace", "Hız"],
  ["shooting", "Şut"],
  ["passing", "Pas"],
  ["defending", "Savunma"],
  ["physical", "Fizik"],
  ["goalkeeping", "Kalecilik"],
];

const BEST_OF: Record<Position, string> = {
  GK: "En iyi kalecin olur",
  DEF: "En iyi savunmacın olur",
  MID: "En iyi orta sahan olur",
  FWD: "En iyi forvetin olur",
};

const MIN_OVR = 50;
const TOP_AGE = 40;
const premium = (l: TransferListingView) =>
  l.marketValueEur > 0 ? Math.round(((l.priceEur - l.marketValueEur) / l.marketValueEur) * 100) : 0;

export function MarketTab({ data, onScout }: { data: TransferPageData; onScout: () => void }) {
  /*
    A filter at its end stop means "no limit". The old defaults (€80M, 60
    overall, 35 years) silently hid the dearest and oldest listings from a
    manager who had not touched a single control.
  */
  const topPrice = Math.max(10, Math.ceil(data.marketStats.topPrice / 5_000_000) * 5);
  const [pos, setPos] = useState<PosFilter>("ALL");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [minOvr, setMinOvr] = useState(MIN_OVR);
  const [maxAge, setMaxAge] = useState(TOP_AGE);
  const [onlyWatched, setOnlyWatched] = useState(false);
  const [sort, setSort] = useState<SortKey>("new");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const active = [maxPrice !== null, minOvr > MIN_OVR, maxAge < TOP_AGE, onlyWatched].filter(Boolean).length;
  const reset = () => {
    setPos("ALL");
    setMaxPrice(null);
    setMinOvr(MIN_OVR);
    setMaxAge(TOP_AGE);
    setOnlyWatched(false);
  };

  /*
    "Does this player actually improve my team?" is the question a market
    exists to answer. `userSquad` is already loaded for the Sell tab, so the
    comparison costs nothing.
  */
  const squadBest = useMemo(() => {
    const best: Partial<Record<Position, number>> = {};
    for (const p of data.userSquad) best[p.position] = Math.max(best[p.position] ?? 0, p.overall);
    return best;
  }, [data.userSquad]);

  const rows = useMemo(() => {
    const list = data.listings.filter(
      (p) =>
        (pos === "ALL" || p.position === pos) &&
        (maxPrice === null || p.priceEur <= maxPrice * 1_000_000) &&
        (minOvr === MIN_OVR || p.overall >= minOvr) &&
        (maxAge === TOP_AGE || p.age <= maxAge) &&
        (!onlyWatched || p.watching),
    );
    const by: Record<SortKey, (a: TransferListingView, b: TransferListingView) => number> = {
      new: (a, b) => a.hoursOn - b.hoursOn || b.overall - a.overall,
      ovr: (a, b) => b.overall - a.overall,
      deal: (a, b) => premium(a) - premium(b),
      "price-asc": (a, b) => a.priceEur - b.priceEur,
      "price-desc": (a, b) => b.priceEur - a.priceEur,
      age: (a, b) => a.age - b.age,
    };
    return list.sort(by[sort]);
  }, [data.listings, pos, maxPrice, minOvr, maxAge, onlyWatched, sort]);

  return (
    <>
      <div className={s.tools}>
        <p className="sr-only" aria-live="polite">
          {rows.length} oyuncu
        </p>
        <Pick label="Mevki" value={pos} onChange={(v) => setPos(v as PosFilter)}>
          <option value="ALL">Tüm Mevkiler</option>
          {(["GK", "DEF", "MID", "FWD"] as const).map((p) => (
            <option key={p} value={p}>
              {POS_FULL[p]}
            </option>
          ))}
        </Pick>
        <Pick label="Sıralama" value={sort} onChange={(v) => setSort(v as SortKey)}>
          {SORTS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Pick>
        <button type="button" className={`btn btn-ghost ${s.filter}`} aria-label={active > 0 ? `Filtrele, ${active} açık` : "Filtrele"} aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal size={18} strokeWidth={1.7} />
          <span>Filtrele</span>
          {active > 0 && <b>{active}</b>}
        </button>
      </div>

      {filtersOpen && (
        <Dialog title="Filtrele" onClose={() => setFiltersOpen(false)}>
          <div className={s.form}>
            <RangeField
              label="En yüksek fiyat"
              min={1}
              max={topPrice}
              value={Math.min(maxPrice ?? topPrice, topPrice)}
              display={maxPrice === null ? "Sınır yok" : `€${maxPrice}M`}
              onChange={(n) => setMaxPrice(n >= topPrice ? null : n)}
            />
            <RangeField
              label="En düşük güç"
              min={MIN_OVR}
              max={90}
              value={minOvr}
              display={minOvr === MIN_OVR ? "Sınır yok" : `${minOvr}`}
              onChange={setMinOvr}
              fill="end"
            />
            <RangeField
              label="En büyük yaş"
              min={17}
              max={TOP_AGE}
              value={maxAge}
              display={maxAge === TOP_AGE ? "Sınır yok" : `${maxAge}`}
              onChange={setMaxAge}
            />
            <label className={s.check}>
              Yalnız izlediklerim
              <input type="checkbox" checked={onlyWatched} onChange={(e) => setOnlyWatched(e.target.checked)} />
            </label>
            <div className={s.formEnd}>
              <button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>
                {rows.length} Oyuncuyu Gör
              </button>
              {active > 0 && (
                <button type="button" className="btn btn-ghost" onClick={reset}>
                  Temizle
                </button>
              )}
            </div>
          </div>
        </Dialog>
      )}

        {rows.length > 0 ? (
          <div className={`glass ${s.list}`}>
            {rows.map((p) => (
              <MarketRow
                key={p.id}
                listing={p}
                crestLookup={data.crestLookup}
                balanceEur={data.balanceEur}
                squadBest={squadBest[p.position]}
                windowOpen={data.window.open}
              />
            ))}
          </div>
        ) : (
          <div className={`glass ${s.nothing}`}>
            <h2>{data.listings.length === 0 ? "Pazar Şu An Boş" : "Bu Filtreye Uyan Yok"}</h2>
            <p>
              {data.listings.length === 0
                ? "Yeni ilanlar geldikçe burada görünür. Beklemek istemiyorsan kaşif gönder."
                : "Filtreyi gevşet ya da aradığın tarifi kaşife ver."}
            </p>
            <div>
              {data.listings.length > 0 && (
                <button type="button" className="btn" onClick={reset}>
                  Filtreyi Temizle
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={onScout}>
                <Compass size={16} strokeWidth={1.8} /> Kaşif Gönder
              </button>
            </div>
          </div>
        )}

      {data.globalTicker.length > 0 && (
        <details className={s.fold}>
          <summary>
            Ligde Son Transferler
            <ChevronDown size={18} strokeWidth={1.7} aria-hidden />
          </summary>
          <ul className={`glass ${s.list}`}>
            {data.globalTicker.slice(0, 8).map((t, i) => (
              <li key={`${t.player}-${i}`} className={s.plain}>
                <CrestMark club={data.crestLookup[t.buyerClubId] ?? NO_CLUB} size={26} />
                <span>{t.player}</span>
                <em>{t.buyer}</em>
                <b>{fmtEUR(t.priceEur)}</b>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** Yazı gibi duran yerel seçim kutusu. */
function Pick({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <span className={s.pick}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={16} strokeWidth={1.8} aria-hidden />
    </span>
  );
}

function MarketRow({
  listing: l,
  crestLookup,
  balanceEur,
  squadBest,
  windowOpen,
}: {
  listing: TransferListingView;
  crestLookup: CrestLookup;
  balanceEur: number;
  /** Best overall the user already fields in this player's position. */
  squadBest: number | undefined;
  windowOpen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const kit = (l.sellerClubId && crestLookup[l.sellerClubId]) || NO_CLUB;
  const isAuction = l.bidsCloseAtMs !== null;
  const leading = isAuction && l.myBidEur !== null && l.myBidEur === l.topBidEur;
  // Open at the asking price, raise over the leader. The server re-checks the
  // band and the deadline; this only picks a sensible one-tap default.
  // Bids are typed in tenths of a million, so the default is rounded up to one.
  const nextBid =
    Math.ceil((l.topBidEur === null ? l.priceEur : l.topBidEur * 1.05) / 100_000) * 100_000;
  const [bidM, setBidM] = useState("");
  const [bidError, setBidError] = useState<string>();
  const bidEur = Math.round(Number(bidM.replace(",", ".")) * 1_000_000);
  const cost = isAuction ? nextBid : l.priceEur;
  const canAfford = balanceEur >= cost;

  /*
    A price is not information; a price relative to what the player is worth
    is. This is the number a manager acts on, so it sits right under it.
  */
  const pct = premium(l);
  const deal =
    pct <= -3
      ? { text: `%${-pct} ucuz`, tone: "good" }
      : pct < 3
        ? { text: "Tam değerinde", tone: "even" }
        : { text: `%${pct} pahalı`, tone: "even" };

  // Measured against the best you already have in that position, because that
  // is who he would have to displace.
  const diff = squadBest === undefined ? null : l.overall - squadBest;
  const fit = diff !== null && diff >= 1 ? BEST_OF[l.position] : null;

  const closes = (() => {
    // eslint-disable-next-line react-hooks/purity -- a countdown read; the page refreshes every 30 s
    const now = Date.now();
    if (!l.bidsCloseAtMs) return "";
    const secs = (l.bidsCloseAtMs - now) / 1000;
    return secs <= 0 ? "Kapanıyor" : `${durationTr(secs)} kaldı`;
  })();

  const bid = () =>
    startTransition(async () => {
      const res = await placeBid({ listingId: l.id, amountEur: bidEur });
      // The reason stays next to the number it is about.
      if (!res.ok) {
        setBidError(res.error);
        return;
      }
      setAsking(false);
      toast({
        icon: <Gavel size={18} />,
        title: res.raised ? "Teklifin Yükseltildi" : "Teklifin Kaydedildi",
        body: `${l.name}, ${fmtEUR(bidEur)}`,
        accent: "var(--gold)",
      });
    });
  const pullBid = () =>
    startTransition(async () => {
      const res = await withdrawBid(l.id);
      toast(
        res.ok
          ? { icon: <Check size={18} />, title: "Teklifin Geri Çekildi", body: l.name, accent: "var(--muted)" }
          : { icon: <AlertTriangle size={18} />, title: "Geri Çekilemedi", body: res.error, accent: "var(--danger)" },
      );
    });

  const buy = () =>
    startTransition(async () => {
      const res = await buyListing(l.id);
      toast(
        res.ok
          ? {
              icon: <Check size={18} />,
              title: `${res.playerName} Takımında`,
              body: "Oyuncu kadrona katıldı.",
              accent: "var(--emerald)",
            }
          : { icon: <AlertTriangle size={18} />, title: "Alınamadı", body: res.error, accent: "var(--danger)" },
      );
    });

  const [asking, setAsking] = useState(false);
  const label = isAuction ? (l.myBidEur !== null ? "Yükselt" : "Teklif Ver") : "Satın Al";

  return (
    <article className={s.item} data-open={open || undefined}>
      {asking && (
        <Dialog
          title={isAuction ? `${l.name} İçin Teklifin` : `${l.name}, ${fmtEUR(cost)}`}
          sub={
            isAuction
              ? `${l.topBidEur === null ? `Açılış fiyatı ${fmtEUR(l.priceEur)}` : `${leading ? "En yüksek teklif senin" : "En yüksek teklif"}, ${fmtEUR(l.topBidEur)}`}. Kasanda ${fmtEUR(balanceEur)} var, kazanırsan ödersin.`
              : `Kasanda ${fmtEUR(balanceEur - cost)} kalır. ${roleName(l.role)}, gücü ${l.overall}, ${l.age} yaşında.`
          }
          onClose={() => setAsking(false)}
          locked={pending}
        >
          {isAuction ? (
            <form
              className={s.form}
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                bid();
              }}
            >
              <label className={s.money}>
                €
                <input
                  inputMode="decimal"
                  value={bidM}
                  autoFocus
                  aria-label="Teklifin, milyon euro"
                  aria-invalid={!!bidError || undefined}
                  aria-describedby={`bid-${l.id}`}
                  disabled={pending}
                  onChange={(e) => {
                    setBidM(e.target.value);
                    setBidError(undefined);
                  }}
                />
                M
              </label>
              <p id={`bid-${l.id}`} className={s.formNote} data-bad={!!bidError || undefined} aria-live="polite">
                {bidError ?? `Piyasa değeri ${fmtEUR(l.marketValueEur)}`}
              </p>
              <div className={s.formEnd}>
                <button type="submit" className="btn btn-primary" disabled={pending || !(bidEur > 0)}>
                  {pending ? "Bekle…" : label}
                </button>
              </div>
            </form>
          ) : (
            <div className={s.formEnd}>
              <button
                type="button"
                className="btn btn-primary"
                autoFocus
                disabled={pending}
                onClick={() => {
                  buy();
                  setAsking(false);
                }}
              >
                {label}
              </button>
            </div>
          )}
        </Dialog>
      )}
      <div className={s.row} onClick={() => setOpen(!open)}>
        <Shirt club={kit} number={l.num} keeper={l.position === "GK"} size={48} />
        <div className={s.who}>
          {/* The whole row toggles on click, but a div is not reachable by
              keyboard and cannot be a button (it holds one). The name is the
              keyboard handle for the same toggle. */}
          <button
            type="button"
            aria-expanded={open}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(!open);
            }}
          >
            {l.name}
          </button>
          <span>
            {roleName(l.role)}, {l.age} yaş
          </span>
        </div>
        {/* Read from Date.now() during render, so the server's minute and the
            hydrating browser's can differ by one. */}
        <span className={s.note} suppressHydrationWarning>
          {isAuction
            ? `${leading ? "Öndesin" : l.myBidEur !== null ? "Geçildin" : "Açık artırma"}, ${closes}`
            : l.myAutoBidEur !== null
              ? `${fmtEUR(l.myAutoBidEur)} olunca alınacak`
              : fit}
        </span>
        <span className={s.ovr} title="Genel güç">
          {l.overall}
        </span>
        <div className={s.price}>
          <b>{fmtEUR(isAuction && l.topBidEur !== null ? l.topBidEur : l.priceEur)}</b>
          <span data-tone={isAuction ? undefined : deal.tone}>
            {isAuction ? (l.bidCount === 0 ? "Teklif yok" : `${l.bidCount} teklif`) : deal.text}
          </span>
        </div>
        <button
          type="button"
          className="btn"
          disabled={!canAfford || !windowOpen || pending}
          onClick={(e) => {
            e.stopPropagation();
            setBidM(String(nextBid / 1_000_000).replace(".", ","));
            setBidError(undefined);
            setAsking(true);
          }}
        >
          {pending ? "Bekle…" : !windowOpen ? "Dönem Kapalı" : canAfford ? label : "Bütçen Yetmiyor"}
        </button>
      </div>

      {open && (
        <div className={s.detail}>
          <dl className={s.attrs}>
            {ATTRS.filter(([k]) => (l.position === "GK") === (k === "goalkeeping") || k !== "goalkeeping").map(([k, full]) => (
              <div key={k}>
                <dt>{full}</dt>
                <dd>{l[k]}</dd>
              </div>
            ))}
            <div>
              <dt>Potansiyel</dt>
              <dd>{l.potential}</dd>
            </div>
          </dl>
          <p>
            {nationName(l.nationality)}, {l.sellerClubName ?? "kulüpsüz"}. Piyasa değeri {fmtEUR(l.marketValueEur)},{" "}
            {l.hoursOn < 1 ? "ilana az önce çıktı" : `${durationTr(l.hoursOn * 3600).split(" ").slice(0, 2).join(" ")} önce ilana çıktı`}.
            {l.myBidEur !== null && ` Teklifin ${fmtEUR(l.myBidEur)}.`}
            {squadBest !== undefined && ` Bu mevkide en iyi oyuncun ${squadBest}.`}
          </p>
          <div className={s.actions}>
            <Link href={`/player/${l.playerId}`} className="btn btn-ghost">
              Oyuncu Sayfası
            </Link>
            <ListingExtraActions
              listingId={l.id}
              playerId={l.playerId}
              priceEur={l.priceEur}
              watching={l.watching}
              autoBidEur={l.myAutoBidEur}
              // An auction never gets cheaper, so there is no price to wait for.
              canAutoBuy={!isAuction && windowOpen}
            />
            {isAuction && l.myBidEur !== null && (
              <button type="button" className="btn btn-ghost" disabled={pending} onClick={pullBid}>
                Teklifimi Geri Çek
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
