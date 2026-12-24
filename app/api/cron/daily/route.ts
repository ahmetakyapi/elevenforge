/**
 * Günlük görev: bütün ligleri şimdiye getirir (lib/jobs/game-loop.ts).
 *
 * Yeniden çağırmak güvenlidir. Her iş kendi gününü bir kez kapar; süresi yetmeyen
 * lig sıradaki çağrıya ya da menajeri oyunu açana kadar bekler.
 */
import { NextResponse } from "next/server";
import { verifyCron } from "@/lib/cron/verify";
import { runGameLoop } from "@/lib/jobs/game-loop";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Süre sınırına, elindeki günü bitirecek kadar pay bırakır. */
const BUDGET_MS = 230_000;

/** Bağlantı adresinin yalnız bölge parçası: gecikmenin nereden geldiğini gösterir. */
const databaseRegion = () =>
  process.env.DATABASE_URL?.match(/\.([a-z]+-[a-z]+-\d)\./)?.[1] ?? "bilinmiyor";

async function handle(req: Request) {
  const deny = await verifyCron(req);
  if (deny) return deny;
  const startedAt = Date.now();
  const report = await runGameLoop({ budgetMs: BUDGET_MS });
  const body = { ...report, elapsedMs: Date.now() - startedAt, databaseRegion: databaseRegion() };
  console.log("[oyun günü]", JSON.stringify(body));
  return NextResponse.json(body, { status: report.failed.length === 0 ? 200 : 500 });
}

export { handle as GET, handle as POST };
