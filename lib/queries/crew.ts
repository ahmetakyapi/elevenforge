import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { timeAgoTr } from "@/lib/time-words";
import { chatMessages, clubs, feedEvents, users } from "@/lib/schema";
import { formatInZone } from "@/lib/match-time";
import type { LeagueContext } from "@/lib/session";
import type { CrestLookup } from "@/lib/queries/transfer";

export type CrewMemberView = {
  userId: string;
  userName: string;
  clubId: string;
  clubName: string;
  clubShort: string;
  isBot: boolean;
  isMe: boolean;
};

export type ChatMessageView = {
  id: string;
  userId: string;
  userName: string;
  clubId: string;
  body: string;
  timeLabel: string;
  isMe: boolean;
};

/** Bir lig maçı akış satırının ayrıştırılmış hâli. */
export type FeedResult = {
  homeId: string;
  homeName: string;
  homeScore: number;
  awayId: string;
  awayName: string;
  awayScore: number;
  /** "Bouchouari 17', 36'" biçiminde, oyuncu başına bir kez. */
  scorers: string[];
};

/**
 * Maç satırı veritabanında tek cümle durur ("A 0 - 5 B — X 17', Y 32'").
 * İki kulüp de ligde bulunursa skor satırına çevrilir; bulunamazsa null döner
 * ve satır düz metin olarak kalır, hiçbir şey tahmin edilmez.
 */
export function parseFeedResult(
  text: string,
  clubIdByName: Map<string, string>,
): FeedResult | null {
  const [line, goals = ""] = text.split(" — ");
  const m = /^(.+) (\d+) - (\d+) (.+)$/.exec(line);
  if (!m) return null;
  const homeId = clubIdByName.get(m[1]);
  const awayId = clubIdByName.get(m[4]);
  if (!homeId || !awayId) return null;
  const minutes = new Map<string, string[]>();
  for (const g of goals.split(", ")) {
    const hit = /^(.+) (\d+)'$/.exec(g);
    if (!hit) continue;
    minutes.set(hit[1], [...(minutes.get(hit[1]) ?? []), `${hit[2]}'`]);
  }
  return {
    homeId,
    homeName: m[1],
    homeScore: Number(m[2]),
    awayId,
    awayName: m[4],
    awayScore: Number(m[3]),
    scorers: [...minutes].map(([name, mins]) => `${name} ${mins.join(", ")}`),
  };
}

/** Akış cümlelerindeki uzun çizgi arayüzde iki noktaya döner. */
export const feedText = (text: string) => text.replaceAll(" — ", ": ");

export type FeedItemView = {
  id: string;
  type: "transfer" | "match" | "scout" | "paper" | "morale";
  text: string;
  clubId: string | null;
  relativeTime: string;
  result: FeedResult | null;
};

export type CrewPageData = {
  roster: CrewMemberView[];
  messages: ChatMessageView[];
  feed: FeedItemView[];
  crestLookup: CrestLookup;
  userId: string;
  inviteCode: string;
};


export async function loadCrewData(ctx: LeagueContext): Promise<CrewPageData> {
  const { league, user } = ctx;

  // Roster: all clubs in league + owner info (if any)
  const clubRows = await db
    .select()
    .from(clubs)
    .where(eq(clubs.leagueId, league.id));

  const ownerIds = clubRows
    .map((c) => c.ownerUserId)
    .filter((id): id is string => !!id);
  // One query for every owner, not one per owner. The crew page polls every
  // few seconds, so an N+1 here is N+1 round-trips per member per poll.
  const ownerRows = ownerIds.length
    ? await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, ownerIds))
    : [];
  const ownerMap = new Map(ownerRows.map((u) => [u.id, u]));

  const roster: CrewMemberView[] = clubRows.map((c) => {
    const owner = c.ownerUserId ? ownerMap.get(c.ownerUserId) : undefined;
    return {
      userId: c.ownerUserId ?? "",
      userName: owner?.name ?? `Bot · ${c.shortName}`,
      clubId: c.id,
      clubName: c.name,
      clubShort: c.shortName,
      isBot: c.isBot,
      isMe: c.id === ctx.club.id,
    };
  });

  // Chat messages (last 50)
  const msgRows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.leagueId, league.id))
    .orderBy(desc(chatMessages.sentAt))
    .limit(50);
  msgRows.reverse();
  const userClubMap = new Map(clubRows.map((c) => [c.ownerUserId ?? "", c]));
  const userNameMap = new Map<string, string>();
  userNameMap.set(user.id, user.name);
  for (const u of ownerRows.flat()) userNameMap.set(u.id, u.name);
  const messages: ChatMessageView[] = msgRows.map((m) => {
    const sentAt = new Date(m.sentAt);
    const memberClub = userClubMap.get(m.userId);
    return {
      id: m.id,
      userId: m.userId,
      userName: userNameMap.get(m.userId) ?? "Bilinmeyen",
      clubId: memberClub?.id ?? "",
      body: m.body,
      // Ligin saat diliminde: sunucunun saati (Vercel'de UTC) üç saat geri
      // yazıyordu.
      timeLabel: formatInZone(sentAt, league.timeZone, {
        hour: "2-digit",
        minute: "2-digit",
      }),
      isMe: m.userId === user.id,
    };
  });

  // Feed events (last 30)
  const feedRows = await db
    .select()
    .from(feedEvents)
    .where(eq(feedEvents.leagueId, league.id))
    .orderBy(desc(feedEvents.createdAt))
    .limit(30);
  const now = Date.now();
  const clubIdByName = new Map(clubRows.map((c) => [c.name, c.id]));
  const feed: FeedItemView[] = feedRows.map((f) => ({
    id: f.id,
    type: f.eventType,
    text: feedText(f.text),
    clubId: f.clubId,
    relativeTime: timeAgoTr(new Date(f.createdAt).getTime(), now),
    result: f.eventType === "match" ? parseFeedResult(f.text, clubIdByName) : null,
  }));

  const crestLookup: CrestLookup = {};
  for (const c of clubRows) {
    crestLookup[c.id] = {
      color: c.color,
      color2: c.color2,
      short: c.shortName,
    };
  }

  return { roster, messages, feed, crestLookup, userId: user.id, inviteCode: league.inviteCode };
}
