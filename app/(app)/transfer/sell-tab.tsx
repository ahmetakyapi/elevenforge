"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, AlertTriangle } from "lucide-react";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { MAX_LISTING_MULTIPLIER, MIN_LISTING_MULTIPLIER } from "@/lib/economy";
import { fmtEUR } from "@/lib/utils";
import type { MyListingView, SellRowView } from "@/lib/queries/transfer";
import { Dialog } from "../dashboard/dialog";
import { listPlayer, removeListing } from "./actions";
import { roleName } from "./labels";
import s from "./transfer.module.css";

export function SellTab({
  squad,
  listings,
  kit,
  open,
}: {
  squad: SellRowView[];
  listings: MyListingView[];
  kit: KitClub;
  open: boolean;
}) {
  if (squad.length === 0) {
    return (
      <div className={`glass ${s.nothing}`}>
        <h2>Kadronda Oyuncu Yok</h2>
        <p>Satışa çıkaracak oyuncun olduğunda burada listelenir.</p>
      </div>
    );
  }
  const byPlayer = new Map(listings.map((l) => [l.playerId, l]));
  // What is already on the market first, then the most valuable.
  const rows = [...squad].sort(
    (a, b) => Number(byPlayer.has(b.playerId)) - Number(byPlayer.has(a.playerId)) || b.marketValueEur - a.marketValueEur,
  );
  return (
    <div className={`glass ${s.list}`}>
      {rows.map((p) => (
        <SellRow key={p.playerId} p={p} listing={byPlayer.get(p.playerId)} kit={kit} windowOpen={open} />
      ))}
    </div>
  );
}

function SellRow({
  p,
  listing,
  kit,
  windowOpen,
}: {
  p: SellRowView;
  listing: MyListingView | undefined;
  kit: KitClub;
  windowOpen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  // One decimal, not whole millions: a €400K player rounded to €0M and the
  // server refused the listing every time.
  const [asking, setAsking] = useState(
    String(Math.max(0.1, Math.round(p.marketValueEur / 100_000) / 10)).replace(".", ","),
  );
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const priceEur = Math.round(Number(asking.replace(",", ".")) * 1_000_000);
  const ratio = p.marketValueEur > 0 ? priceEur / p.marketValueEur : 1;
  // A rounded price may sit a hair outside the band; the server has the last word.
  const inBand = ratio >= MIN_LISTING_MULTIPLIER - 0.01 && ratio <= MAX_LISTING_MULTIPLIER + 0.01;
  const pct = Math.round((ratio - 1) * 100);

  const list = () =>
    startTransition(async () => {
      const res = await listPlayer({ playerId: p.playerId, priceEur });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast({ icon: <Check size={18} />, title: "İlana Çıktı", body: `${p.name}, ${fmtEUR(priceEur)}`, accent: "var(--emerald)" });
    });
  const remove = (id: string) =>
    startTransition(async () => {
      const res = await removeListing(id);
      toast(
        res.ok
          ? { icon: <Check size={18} />, title: "İlan Geri Çekildi", body: p.name, accent: "var(--muted)" }
          : { icon: <AlertTriangle size={18} />, title: "Geri Çekilemedi", body: res.error, accent: "var(--danger)" },
      );
    });

  const [low, high] = [MIN_LISTING_MULTIPLIER, MAX_LISTING_MULTIPLIER].map((m) => fmtEUR(Math.round(p.marketValueEur * m)));
  const onSale = !!listing || p.isListed;
  return (
    <article className={s.item}>
      <div className={s.row} data-still>
        <Shirt club={kit} number={p.num} keeper={p.position === "GK"} size={48} />
        <div className={s.who}>
          <Link href={`/player/${p.playerId}`}>{p.name}</Link>
          <span>
            {roleName(p.role)}, {p.age} yaş
          </span>
        </div>
        <span className={s.note}>{onSale && "Satışta"}</span>
        <span className={s.ovr} title="Genel güç">
          {p.overall}
        </span>
        <div className={s.price}>
          <b>{fmtEUR(listing ? listing.priceEur : p.marketValueEur)}</b>
          {listing ? <span>istediğin fiyat</span> : <span className="sr-only">piyasa değeri</span>}
        </div>
        {onSale ? (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={pending || !listing}
            onClick={() => listing && remove(listing.id)}
          >
            {pending ? "Bekle…" : "Geri Çek"}
          </button>
        ) : (
          <button type="button" className="btn" disabled={!windowOpen} onClick={() => setOpen(true)}>
            {windowOpen ? "Satışa Çıkar" : "Dönem Kapalı"}
          </button>
        )}
      </div>

      {open && (
        <Dialog
          title={`${p.name} Kaça Satılsın?`}
          sub={`Piyasa değeri ${fmtEUR(p.marketValueEur)}. ${low} ile ${high} arasında isteyebilirsin.`}
          onClose={() => setOpen(false)}
          locked={pending}
        >
          <form
            className={s.form}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              list();
            }}
          >
            <label className={s.money}>
              €
              <input
                inputMode="decimal"
                value={asking}
                autoFocus
                aria-label="İstediğin fiyat, milyon euro"
                aria-invalid={!inBand || undefined}
                aria-describedby="ask-note"
                disabled={pending}
                onChange={(e) => {
                  setAsking(e.target.value);
                  setError(undefined);
                }}
              />
              M
            </label>
            <p id="ask-note" className={s.formNote} data-bad={!inBand || !!error || undefined} aria-live="polite">
              {error ??
                (!inBand
                  ? `Fiyat ${low} ile ${high} arasında olmalı`
                  : Math.abs(pct) < 3
                    ? "Tam değerinde"
                    : `Değerinin %${Math.abs(pct)} ${pct > 0 ? "üstünde" : "altında"}`)}
            </p>
            {p.recentCostEur !== null && (
              <p className={s.formNote}>
                Yeni transferin. Bot kulüpler ona şimdilik senin verdiğin {fmtEUR(p.recentCostEur)} üstünde para vermez.
              </p>
            )}
            <div className={s.formEnd}>
              <button type="submit" className="btn btn-primary" disabled={pending || !inBand}>
                {pending ? "Bekle…" : "Satışa Çıkar"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </article>
  );
}
