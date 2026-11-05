import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { PageHeader } from "@/components/craft/page-header";
import { UserPlus, UserX } from "lucide-react";
import { requireLeagueContext } from "@/lib/session";
import { loadFreeAgents } from "@/lib/queries/free-agents";
import { EmptyState, GlassCard } from "@/components/ui/primitives";
import { FreeAgentsList } from "./free-agents-list";

export const dynamic = "force-dynamic";

export default async function FreeAgentsPage() {
  const ctx = await requireLeagueContext();
  const agents = await loadFreeAgents(ctx);
  const balanceEur = Math.round(Number(ctx.club.balanceCents) / 100);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "20px 28px 60px" }}>
      <LiveRefresh intervalMs={45000} />
      <PageHeader
        tone="var(--emerald)"
        icon={<UserPlus size={24} strokeWidth={1.6} />}
        title={<>Serbest Oyuncular</>}
        sub={
          <>
            Kulübü olmayan oyuncular havuzda — transfer ücreti yok, sadece
            piyasa değerinin %40&apos;ı imzalama bonusu. Bütçen: €{(balanceEur / 1_000_000).toFixed(1)}M
          </>
        }
      />

      {agents.length === 0 ? (
        <GlassCard pad={0} hover={false} className="glass-hero">
          <EmptyState
            // A rendered element, not the component: this is a Server
            // Component and EmptyState is a client one. See the note on
            // EmptyStateProps — passing `Icon={UserX}` crashed this page
            // whenever the pool happened to be empty.
            icon={<UserX size={26} strokeWidth={1.7} />}
            title="Havuz Şu An Boş"
            description="Şu anda kulübü olmayan oyuncu yok. Bir kulüp oyuncusunu serbest bıraktığında ya da altyapıdan fazla oyuncu çıktığında burada belirirler."
            tint="var(--muted)"
            compact
          />
        </GlassCard>
      ) : (
        <FreeAgentsList agents={agents} />
      )}
    </div>
  );
}
