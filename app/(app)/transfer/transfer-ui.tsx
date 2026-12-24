"use client";

/**
 * Transfer masası: üç iş, üç görünüm (al, sat, teklifleri cevapla). Süzgeç ve
 * sıralama listenin üstünde tek satır; oyuncunun ayrıntısı satırın içinde.
 */
import { useState } from "react";
import { Compass } from "lucide-react";
import { SectionTitle } from "@/components/layout/section-title";
import type { TransferPageData } from "@/lib/queries/transfer";
import type { OfferView } from "@/lib/queries/offers";
import { Segments } from "../segments";
import { MarketTab } from "./market-tab";
import { SellTab } from "./sell-tab";
import OffersPanel from "./offers-panel";
import { ScoutDialog, ScoutNews } from "./scout-desk";
import s from "./transfer.module.css";

type Tab = "buy" | "sell" | "offers";

export default function TransferUi({
  data,
  offers,
  openScout = false,
}: {
  data: TransferPageData;
  offers: OfferView[];
  openScout?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("buy");
  const [showScout, setShowScout] = useState(openScout);

  // Offers that are waiting on the user, not on the other side.
  const waiting = offers.filter(
    (o) => (o.direction === "in" && o.status === "pending") || (o.direction === "out" && o.status === "countered"),
  ).length;

  const w = data.window;
  const windowLine = w.open
    ? w.closesAtWeek !== null
      ? `${w.label} ${w.closesAtWeek}. hafta sonunda kapanıyor`
      : `${w.label} açık`
    : w.opensAtWeek !== null
      ? `Transfer dönemi kapalı, ${w.opensAtWeek}. haftada açılıyor`
      : "Transfer dönemi kapalı, sezon sonunda açılıyor";

  return (
    <div className="page">
      <SectionTitle
        sub={windowLine}
        right={
          <button type="button" className="btn" onClick={() => setShowScout(true)}>
            <Compass size={18} strokeWidth={1.7} /> Kaşif Gönder
          </button>
        }
      />

      <ScoutNews returned={data.returnedScouts} active={data.activeScouts} kit={data.userClub} />

      <div className={s.top}>
        <Segments
          id="tr-panel"
          label="Transfer İşlemleri"
          value={tab}
          onChange={setTab}
          items={[
            { key: "buy", label: "Satın Al" },
            { key: "sell", label: "Sat" },
            { key: "offers", label: "Teklifler", count: waiting },
          ]}
        />
      </div>

      <div key={tab} id="tr-panel" role="tabpanel" aria-labelledby={`tr-panel-${tab}`} className={s.panel}>
        {tab === "buy" && <MarketTab data={data} onScout={() => setShowScout(true)} />}
        {tab === "sell" && <SellTab squad={data.userSquad} listings={data.myListings} kit={data.userClub} open={w.open} />}
        {tab === "offers" && <OffersPanel offers={offers} windowOpen={data.window.open} />}
      </div>

      {showScout && (
        <ScoutDialog onClose={() => setShowScout(false)} scoutTier={data.scoutTier} inField={data.activeScouts.length} />
      )}
    </div>
  );
}
