import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { requireLeagueContext } from "@/lib/session";
import { loadTransferData } from "@/lib/queries/transfer";
import { loadOffers } from "@/lib/queries/offers";
import TransferUi from "./transfer-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transfer Pazarı" };

export default async function TransferPage({
  searchParams,
}: {
  searchParams: Promise<{ kasif?: string }>;
}) {
  const [ctx, query] = await Promise.all([requireLeagueContext(), searchParams]);
  const [data, offers] = await Promise.all([loadTransferData(ctx), loadOffers(ctx)]);
  return (
    <>
      <LiveRefresh intervalMs={30000} />
      {/* ?kasif=1 opens the scouting desk: the empty free-agent pool links here. */}
      <TransferUi data={data} offers={offers} openScout={query.kasif === "1"} />
    </>
  );
}
