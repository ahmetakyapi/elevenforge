import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { SectionTitle } from "@/components/layout/section-title";
import { requireLeagueContext } from "@/lib/session";
import { loadSquad } from "@/lib/queries/squad";
import { loadFriendlyAllowance } from "@/lib/queries/friendlies";
import { parseStaffJson } from "@/lib/staff";
import { avgOf, dec } from "./shared";
import SquadUi from "./squad-ui";
import { TrainingRows } from "./training-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kadro" };

export default async function SquadPage() {
  const ctx = await requireLeagueContext();
  const [squad, friendly] = await Promise.all([
    loadSquad(ctx),
    loadFriendlyAllowance(ctx.club.id),
  ]);
  return (
    <div className="page">
      <LiveRefresh intervalMs={60_000} />
      <SectionTitle sub={`${squad.length} oyuncu, ortalama güç ${dec(avgOf(squad, (p) => p.ovr))}`} />
      {/* Oyuncunun gelişim hızını kulübün satın aldığı iki şey değiştirir:
          tesis ve antrenör. Tahmin ikisini de bilmezse herkese aynı sayıyı
          söyler. */}
      <TrainingRows
        squad={squad}
        trainingLevel={ctx.club.trainingLevel}
        coachTier={parseStaffJson(ctx.club.staffJson).headCoach?.tier ?? 0}
        weeksLeft={Math.max(0, ctx.league.seasonLength - ctx.league.weekNumber)}
        friendly={friendly}
      />
      <SquadUi
        squad={squad}
        club={{ color: ctx.club.color, color2: ctx.club.color2, short: ctx.club.shortName }}
      />
    </div>
  );
}
