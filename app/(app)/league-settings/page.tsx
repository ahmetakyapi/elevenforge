import { Lock } from "lucide-react";
import { PageHeader } from "@/components/craft/page-header";
import { requireLeagueContext } from "@/lib/session";
import { InviteChip } from "../dashboard/invite-chip";
import { LeagueSettingsForm } from "./form";
import s from "./settings.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lig Ayarları" };

export default async function LeagueSettingsPage() {
  const ctx = await requireLeagueContext();
  const isCommissioner = ctx.league.createdByUserId === ctx.user.id;

  return (
    <div className="page">
      <PageHeader
        title="Lig Ayarları"
        sub={ctx.league.name}
        right={<InviteChip code={ctx.league.inviteCode} />}
      />
      {isCommissioner ? (
        <LeagueSettingsForm
          initial={{
            matchTime: ctx.league.matchTime,
            commissionerOnlyAdvance: ctx.league.commissionerOnlyAdvance,
            manualAdvanceEnabled: ctx.league.manualAdvanceEnabled,
          }}
        />
      ) : (
        <section className={`glass ${s.denied}`}>
          <Lock size={26} strokeWidth={1.6} aria-hidden />
          <div>
            <h2>Ayarlar Kurucuda</h2>
            <p className={s.desc}>
              Maç saatini ve oynatma yetkisini yalnız ligi kuran değiştirebilir. Maçlar her gün saat{" "}
              {ctx.league.matchTime}.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
