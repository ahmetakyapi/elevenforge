/**
 * Yeni lig kurar: iki küme, 36 kulüp, gerçek kadrolar, fikstür ve kupa kurası.
 *
 * Hepsi bir işlemde yazılır. Eskiden art arda on ayrı adımdı; biri düşünce
 * geriye oyuncusuz kulüplerden oluşan ama "oynanıyor" görünen bir lig kalıyor,
 * kuran kişi onun içinde sıkışıyordu.
 */
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { seasonFixtures } from "@/lib/calendar";
import { chooseGamePlan } from "@/lib/ai/game-plan";
import { traitForClub } from "@/lib/ai/profile";
import { db } from "@/lib/db";
import { updateRows } from "@/lib/db-batch";
import { seasonBudgetCents } from "@/lib/economy";
import { generateCupBracket } from "@/lib/jobs/cup";
import { restockShelf } from "@/lib/jobs/transfer-bots";
import { packPlayerRows, tierFor } from "@/lib/league-setup";
import { MARKET_TARGET_LISTINGS } from "@/lib/market-quality";
import { matchKickoff } from "@/lib/match-time";
import { hashId, makeRng } from "@/lib/rng";
import {
  clubs,
  feedEvents,
  fixtures,
  leagues,
  players,
  users,
} from "@/lib/schema";
import { goalFor } from "@/lib/season-rules";
import { SQUAD_PACKS, SQUAD_PACKS_D2 } from "@/lib/squad-packs";
import { deriveShortName } from "@/lib/utils";

/** Bu kadar yakın bir maça kadro yetişmez, ilk hafta ertesi güne kalır. */
const LEAST_NOTICE_MS = 60 * 60 * 1000;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function freeInviteCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = Array.from(
      { length: 6 },
      () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
    ).join("");
    const clash = await db
      .select({ id: leagues.id })
      .from(leagues)
      .where(eq(leagues.inviteCode, code))
      .limit(1);
    if (clash.length === 0) return code;
  }
  throw new Error("Davet kodu üretilemedi.");
}

export async function createStarterLeague(input: {
  userId: string;
  teamName: string;
  matchTime?: string;
  visibility?: "private" | "public";
  accentColor?: string;
  manualAdvanceEnabled?: boolean;
}): Promise<{ leagueId: string; clubId: string; inviteCode: string }> {
  const inviteCode = await freeInviteCode();
  const packs = [
    ...SQUAD_PACKS.map((pack, i) => ({
      pack,
      division: 1,
      prestige: tierFor(i, 1).prestige,
    })),
    ...SQUAD_PACKS_D2.map((pack, i) => ({
      pack,
      division: 2,
      prestige: tierFor(i, 2).prestige,
    })),
  ];
  const prestigeIn = (division: number) =>
    packs.filter((p) => p.division === division).map((p) => p.prestige);

  return db.transaction(async (tx) => {
    const [league] = await tx
      .insert(leagues)
      .values({
        name: `${input.teamName} Ligi`,
        inviteCode,
        createdByUserId: input.userId,
        seasonLength: (SQUAD_PACKS.length - 1) * 2,
        matchTime: input.matchTime ?? "21:00",
        visibility: input.visibility ?? "private",
        accentColor: input.accentColor ?? "#dc2626",
        status: "active",
        manualAdvanceEnabled: input.manualAdvanceEnabled ?? false,
      })
      .returning();

    // İlk paket kuran kişinindir ve onun verdiği adı taşır. Ötekiler gerçek
    // adlarıyla kalır; taktiklerini aşağıda kişilikleri kurar.
    const clubRows = await tx
      .insert(clubs)
      .values(
        packs.map(({ pack: { club }, division, prestige }, i) => ({
          leagueId: league.id,
          division,
          ownerUserId: i === 0 ? input.userId : null,
          isBot: i !== 0,
          aiManaged: i !== 0,
          name: i === 0 ? input.teamName : club.name,
          shortName: i === 0 ? deriveShortName(input.teamName) : club.short,
          city: club.city,
          color: club.color,
          color2: club.color2,
          balanceCents: seasonBudgetCents(prestige, division),
          prestige,
          boardSeasonGoal: goalFor(
            { prestige, division },
            prestigeIn(division),
          ),
        })),
      )
      .returning();
    const mine = clubRows.find((c) => c.ownerUserId === input.userId)!;

    await tx
      .update(users)
      .set({ currentLeagueId: league.id })
      .where(eq(users.id, input.userId));

    const squads = await tx
      .insert(players)
      .values(
        clubRows.flatMap((club, i) =>
          packPlayerRows(
            league.id,
            club.id,
            packs[i].pack,
            makeRng(hashId(club.id)),
          ),
        ),
      )
      .returning();

    // Botlar ilk günden kendi oyunlarıyla görünür; dizilişi kadroları seçer.
    const looks = clubRows
      .filter((c) => c.aiManaged)
      .map((club) => {
        const trait = traitForClub(club.id);
        const { formation, dials } = chooseGamePlan({
          squad: squads.filter((p) => p.clubId === club.id),
          trait,
          rng: makeRng(hashId(club.id)),
        });
        return { id: club.id, formation, ...dials };
      });
    await updateRows(tx, clubs, looks, [
      "formation",
      "mentality",
      "pressing",
      "tempo",
      "defLine",
      "passingStyle",
      "width",
      "aggression",
    ]);

    const now = new Date();
    const tonight = matchKickoff(now, 0, league.matchTime, league.timeZone);
    const firstDay =
      tonight.getTime() - now.getTime() >= LEAST_NOTICE_MS ? 0 : 1;
    await tx
      .insert(fixtures)
      .values(
        seasonFixtures({
          league,
          seasonNumber: league.seasonNumber,
          clubs: clubRows,
          from: now,
          firstDay,
        }),
      );
    await generateCupBracket(league.id, league.seasonNumber, tx);
    // Pazar ilk günden dolu açılır.
    await restockShelf(tx, league, now, MARKET_TARGET_LISTINGS);

    await tx.insert(feedEvents).values({
      leagueId: league.id,
      clubId: mine.id,
      eventType: "morale",
      text: `${input.teamName} ligine katıldı. İlk maç ${firstDay === 0 ? "bugün" : "yarın"} saat ${league.matchTime}.`,
    });

    return { leagueId: league.id, clubId: mine.id, inviteCode };
  });
}
