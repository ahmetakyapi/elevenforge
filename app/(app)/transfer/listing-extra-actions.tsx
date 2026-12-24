"use client";

import { AlertTriangle, Target, Timer } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { cancelAutoBid, placeAutoBid } from "./auto-bid-actions";
import { WishlistToggle } from "./wishlist-toggle";
import s from "./transfer.module.css";

/** Euros as the tenth of a million a manager types, with a Turkish comma. */
const inM = (eur: number) => String(Math.max(0.1, Math.round(eur / 100_000) / 10)).replace(".", ",");

/**
 * Expanded-listing quick actions: automatic purchase + wishlist. The button
 * opens an inline ceiling; once submitted, the next transfer-bots tick (or a
 * direct buy) completes the purchase the moment the listing price drops to it.
 */
export function ListingExtraActions({
  listingId,
  playerId,
  priceEur,
  watching = false,
  autoBidEur = null,
  canAutoBuy = true,
}: {
  listingId: string;
  playerId: string;
  priceEur: number;
  watching?: boolean;
  /** The ceiling already set for this listing, if there is one. */
  autoBidEur?: number | null;
  canAutoBuy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [maxM, setMaxM] = useState(inM(autoBidEur ?? priceEur * 0.85));
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = () => {
    const maxEur = Math.round(Number(maxM.replace(",", ".")) * 1_000_000);
    if (!(maxEur > 0)) {
      toast({
        icon: <AlertTriangle size={18} />,
        title: "Geçersiz Fiyat",
        body: "Üst sınır sıfırdan büyük olmalı.",
        accent: "var(--danger)",
      });
      return;
    }
    startTransition(async () => {
      const res = await placeAutoBid({ listingId, maxEur });
      if (!res.ok) {
        toast({ icon: <AlertTriangle size={18} />, title: "Kurulamadı", body: res.error, accent: "var(--danger)" });
        return;
      }
      setOpen(false);
      toast({
        icon: <Target size={18} />,
        title: "Otomatik Alım Kuruldu",
        body: `Fiyat €${maxM}M ya da altına inince senin adına alınır.`,
        accent: "var(--emerald)",
      });
    });
  };

  const cancel = () =>
    startTransition(async () => {
      const res = await cancelAutoBid({ listingId });
      if (!res.ok) {
        toast({ icon: <AlertTriangle size={18} />, title: "Kaldırılamadı", body: res.error, accent: "var(--danger)" });
        return;
      }
      toast({ icon: <Timer size={18} />, title: "Otomatik Alım Kaldırıldı", accent: "var(--muted)" });
    });

  return (
    <>
      <WishlistToggle playerId={playerId} initial={watching} />
      {autoBidEur !== null && !open ? (
        <button type="button" className="btn btn-ghost" onClick={cancel} disabled={pending}>
          <Timer size={18} strokeWidth={1.7} />
          Otomatik Alımı Kaldır
        </button>
      ) : !canAutoBuy ? null : !open ? (
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)} disabled={pending}>
          <Timer size={18} strokeWidth={1.7} />
          Fiyat Düşünce Al
        </button>
      ) : (
        <form
          className={s.auto}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label>
            En fazla €
            <input
              inputMode="decimal"
              value={maxM}
              onChange={(e) => setMaxM(e.target.value)}
              className="input"
              autoFocus
            />
            M
          </label>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Bekle…" : "Kur"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Vazgeç
          </button>
        </form>
      )}
    </>
  );
}
