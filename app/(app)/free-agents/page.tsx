import Link from "next/link";
import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { SectionTitle } from "@/components/layout/section-title";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import { requireLeagueContext } from "@/lib/session";
import { loadFreeAgents, loadMarketCount } from "@/lib/queries/free-agents";
import s from "../transfer/transfer.module.css";
import { FreeAgentsList } from "./free-agents-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Serbest Oyuncular" };

export default async function FreeAgentsPage() {
  const ctx = await requireLeagueContext();
  const [agents, marketCount] = await Promise.all([loadFreeAgents(ctx), loadMarketCount(ctx)]);

  const window = transferWindow(ctx.league);

  return (
    <div className="page">
      <LiveRefresh intervalMs={45000} />
      <SectionTitle sub={window.open ? "Bonservis yok, yalnız imza parası ödersin." : windowClosedError(window).error} />
      {agents.length === 0 ? (
        <section className={`glass ${s.nothing}`}>
          <h2>Şu An Boşta Oyuncu Yok</h2>
          <p>Bir kulüp oyuncusunu serbest bıraktığında burada görünür. O zamana kadar aradığın ismi pazarda bulabilirsin.</p>
          <div>
            <Link href="/transfer" className="btn btn-primary">
              {marketCount > 0 ? `Pazardaki ${marketCount} Oyuncuya Bak` : "Transfer Pazarına Git"}
            </Link>
            <Link href="/transfer?kasif=1" className="btn btn-ghost">
              Kaşif Gönder
            </Link>
          </div>
        </section>
      ) : (
        <FreeAgentsList agents={agents} windowOpen={window.open} balanceEur={Math.round(Number(ctx.club.balanceCents) / 100)} />
      )}
    </div>
  );
}
