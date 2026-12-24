import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { requireLeagueContext } from "@/lib/session";
import { loadCrewData } from "@/lib/queries/crew";
import CrewUi from "./crew-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sohbet" };

export default async function CrewPage() {
  const ctx = await requireLeagueContext();
  const data = await loadCrewData(ctx);
  return (
    <>
      {/* Yeni mesajları sohbetin kendisi sorar; bu, akış ve menajer sayısı için. */}
      <LiveRefresh intervalMs={60_000} />
      {/* Başka sekmede lig değişince eski ligin mesajları kalmasın. */}
      <CrewUi key={data.leagueId} data={data} />
    </>
  );
}
