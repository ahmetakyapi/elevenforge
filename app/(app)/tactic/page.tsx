import { requireLeagueContext } from "@/lib/session";
import { loadSquad } from "@/lib/queries/squad";
import TacticUi from "./tactic-ui";
import { parseLineup } from "@/lib/lineup";
import { assignSlots, FORMATIONS } from "@/lib/formations";
import { ratingAt } from "./formations";
import type { TacticPreset } from "./actions";
import type { Formation } from "@/types";
import { tacticsFrom } from "@/lib/tactics";

const ALLOWED_FORMATIONS: Formation[] = [
  "4-3-3",
  "4-4-2",
  "4-2-3-1",
  "3-5-2",
  "5-3-2",
  "4-1-4-1",
];

export const dynamic = "force-dynamic";

export default async function TacticPage() {
  const ctx = await requireLeagueContext();
  const squad = await loadSquad(ctx);
  const formation = (
    ALLOWED_FORMATIONS.includes(ctx.club.formation as Formation)
      ? (ctx.club.formation as Formation)
      : "4-3-3"
  );
  let presets: Array<TacticPreset | null> = Array(7).fill(null);
  try {
    const parsed = JSON.parse(ctx.club.tacticPresets);
    if (Array.isArray(parsed)) {
      presets = [...parsed];
      while (presets.length < 7) presets.push(null);
      presets = presets.slice(0, 7);
    }
  } catch {}

  let subPlan: Array<{ minute: number; outId: string; inId: string }> = [];
  try {
    const parsed = JSON.parse(ctx.club.subPlanJson);
    if (Array.isArray(parsed)) subPlan = parsed.slice(0, 3);
  } catch {}

  // The saved team sheet, filtered to players still in the squad (someone may
  // have been sold since it was written).
  const owned = new Set(squad.map((p) => p.id).filter(Boolean) as string[]);
  const saved = parseLineup(ctx.club.lineupJson);
  // Eski kayıtlarda sıra sahadaki yer değildi; o on bir yerlerine dağıtılır.
  const xi = saved.slotted
    ? saved.xi.map((id) => (owned.has(id) ? id : ""))
    : assignSlots(
        squad.filter((p) => saved.xi.includes(p.id ?? "")),
        FORMATIONS[formation],
        ratingAt,
      ).map((p) => p?.id ?? "");
  const bench = saved.bench.filter((id) => owned.has(id));

  return (
    <TacticUi
      club={{ color: ctx.club.color, color2: ctx.club.color2, short: ctx.club.shortName }}
      squad={squad}
      initial={{ ...tacticsFrom(ctx.club), formation }}
      presets={presets}
      subPlan={subPlan}
      savedXi={xi}
      savedBench={bench}
    />
  );
}
