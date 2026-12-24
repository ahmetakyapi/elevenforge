import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { timeAgoTr } from "@/lib/time-words";
import { chatMessages, clubs, feedEvents, users, type ChatMessageRow } from "@/lib/schema";
import { formatInZone } from "@/lib/match-time";
import type { LeagueContext } from "@/lib/session";
import type { CrestLookup } from "@/lib/queries/transfer";

export type ChatMessageView = {
  id: string;
  userId: string;
  userName: string;
  clubId: string | null;
  body: string;
  sentAtMs: number;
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
function parseFeedResult(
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
const feedText = (text: string) => text.replaceAll(" — ", ": ");

export type FeedItemView = {
  id: string;
  type: "transfer" | "match" | "scout" | "paper" | "morale";
  text: string;
  clubId: string | null;
  relativeTime: string;
  result: FeedResult | null;
};

export type CrewPageData = {
  leagueId: string;
  timeZone: string;
  inviteCode: string;
  me: { userId: string; clubId: string };
  managerCount: number;
  botCount: number;
  messages: ChatMessageView[];
  feed: FeedItemView[];
  crestLookup: CrestLookup;
};

export const messageView = (
  ctx: LeagueContext,
  m: ChatMessageRow & { userName: string; clubId: string | null },
): ChatMessageView => ({
  id: m.id,
  userId: m.userId,
  userName: m.userName,
  clubId: m.clubId,
  body: m.body,
  sentAtMs: m.sentAt.getTime(),
  // Ligin saat diliminde: sunucunun saati (Vercel'de UTC) üç saat geri
  // yazıyordu.
  timeLabel: formatInZone(m.sentAt, ctx.league.timeZone, { hour: "2-digit", minute: "2-digit" }),
  isMe: m.userId === ctx.user.id,
});

/** Son 50 mesaj, eskiden yeniye; `after` verilirse yalnız ondan sonrakiler. */
export async function loadMessages(ctx: LeagueContext, after?: string): Promise<ChatMessageView[]> {
  const rows = await db
    .select({ message: chatMessages, userName: users.name, clubId: clubs.id })
    .from(chatMessages)
    .innerJoin(users, eq(users.id, chatMessages.userId))
    .leftJoin(
      clubs,
      and(eq(clubs.leagueId, chatMessages.leagueId), eq(clubs.ownerUserId, chatMessages.userId)),
    )
    .where(
      and(
        eq(chatMessages.leagueId, ctx.league.id),
        after
          ? gt(
              chatMessages.sentAt,
              db.select({ at: chatMessages.sentAt }).from(chatMessages).where(eq(chatMessages.id, after)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(chatMessages.sentAt))
    .limit(50);
  return rows
    .reverse()
    .map(({ message, userName, clubId }) => messageView(ctx, { ...message, userName, clubId }));
}

export async function loadCrewData(ctx: LeagueContext): Promise<CrewPageData> {
  const { league } = ctx;
  const [clubRows, messages, feedRows] = await Promise.all([
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        shortName: clubs.shortName,
        color: clubs.color,
        color2: clubs.color2,
        isBot: clubs.isBot,
      })
      .from(clubs)
      .where(eq(clubs.leagueId, league.id)),
    loadMessages(ctx),
    db
      .select()
      .from(feedEvents)
      .where(eq(feedEvents.leagueId, league.id))
      .orderBy(desc(feedEvents.createdAt))
      .limit(30),
  ]);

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

  const botCount = clubRows.filter((c) => c.isBot).length;
  return {
    leagueId: league.id,
    timeZone: league.timeZone,
    inviteCode: league.inviteCode,
    me: { userId: ctx.user.id, clubId: ctx.club.id },
    managerCount: clubRows.length - botCount,
    botCount,
    messages,
    feed,
    crestLookup,
  };
}
