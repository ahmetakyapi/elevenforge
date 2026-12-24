/**
 * Yerelde oyun gününü çalıştırır: dakikada bir bütün ligleri şimdiye getirir.
 * Kullanım: ayrı bir uçbirimde `npm run cron:dev`.
 */
// İlk sırada kalmalı: .env.local, veritabanı modülünden önce okunur.
import "./load-env";
import { runGameLoop } from "../lib/jobs/game-loop";
import { assertLocalDatabase } from "./guard-remote-db";

const EVERY_MS = 60_000;

async function main() {
  // Canlı veritabanına bağlanırsa gerçek kulüplerin maçlarını oynatır.
  assertLocalDatabase("cron:dev");
  for (;;) {
    const report = await runGameLoop({ budgetMs: EVERY_MS * 4 }).catch((err) => err);
    console.log(new Date().toISOString(), report);
    await new Promise((next) => setTimeout(next, EVERY_MS));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
