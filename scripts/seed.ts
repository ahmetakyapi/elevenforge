/**
 * Yerel veritabanına oynanabilir bir dünya kurar: bir kullanıcı
 * (ahmet@elevenforge.app / eleven123) ve gerçek kayıt akışının kurduğu lig.
 * Yeniden çalıştırılırsa aynı adlı lig silinip baştan kurulur.
 */
// İlk sırada kalmalı: ötekiler yüklenirken .env.local okunmuş olmalı.
import "./load-env";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { createStarterLeague } from "../lib/actions/create-league";
import { runAiManagers } from "../lib/ai/manager";
import { db } from "../lib/db";
import { clubs, leagues, players, users } from "../lib/schema";
import { assertLocalDatabase } from "./guard-remote-db";

const USER = { email: "ahmet@elevenforge.app", password: "eleven123", name: "Ahmet Akyapı" };
const LEAGUE = { name: "Akyapı Crew", inviteCode: "AKYAPI" };

async function main() {
  assertLocalDatabase("db:seed");
  await db.delete(leagues).where(eq(leagues.name, LEAGUE.name));

  let [user] = await db.select().from(users).where(eq(users.email, USER.email));
  if (!user) {
    [user] = await db
      .insert(users)
      .values({ email: USER.email, name: USER.name, passwordHash: await hash(USER.password, 10) })
      .returning();
  }

  const { leagueId } = await createStarterLeague({
    userId: user.id,
    teamName: "Fenerbahçe",
    manualAdvanceEnabled: true,
  });
  await db.update(leagues).set(LEAGUE).where(eq(leagues.id, leagueId));
  await runAiManagers({ leagueId, force: true });

  const squad = await db.select({ id: players.id }).from(players).where(eq(players.leagueId, leagueId));
  const teams = await db.select({ id: clubs.id }).from(clubs).where(eq(clubs.leagueId, leagueId));
  console.log(`✓ ${LEAGUE.name}: ${teams.length} kulüp, ${squad.length} oyuncu`);
  console.log(`  Giriş: ${USER.email} / ${USER.password}, davet kodu ${LEAGUE.inviteCode}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
