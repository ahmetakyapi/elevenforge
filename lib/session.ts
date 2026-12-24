/**
 * Server-side helper: resolve the current user's league + club context.
 * Used by Server Components to load page-scoped data.
 *
 * A user can own clubs in multiple leagues (joined a friend after creating
 * their own starter). `users.currentLeagueId` is the active selection,
 * updated on join/switch. Falls back to the most-recently-created owned
 * club's league.
 */
import { and, desc, eq } from "drizzle-orm";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  clubs,
  leagues,
  users,
  type Club,
  type League,
  type User,
} from "@/lib/schema";

export type LeagueContext = {
  user: User;
  league: League;
  club: Club;
  ownedLeagues: Array<{ leagueId: string; clubId: string; leagueName: string; clubName: string }>;
  isCommissioner: boolean;
};

export const getSessionUserId = cache(async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { id?: string } | undefined)?.id ?? null;
});

/**
 * Menajer, kulüpleri ve ligleri tek sorguda. Yerleşim ve sayfa aynı istekte
 * bunu paylaşır; `cache` istekler arasında saklamaz, her açılış taze okur.
 */
const loadContext = cache(async (): Promise<LeagueContext | "signed-out" | "no-club"> => {
  const userId = await getSessionUserId();
  if (!userId) return "signed-out";

  const rows = await db
    .select({ user: users, club: clubs, league: leagues })
    .from(users)
    .leftJoin(clubs, eq(clubs.ownerUserId, users.id))
    .leftJoin(leagues, eq(leagues.id, clubs.leagueId))
    .where(eq(users.id, userId))
    .orderBy(desc(clubs.createdAt));
  if (rows.length === 0) return "signed-out";

  const { user } = rows[0];
  const owned = rows.flatMap(({ club, league }) => (club && league ? [{ club, league }] : []));
  const active = owned.find((o) => o.league.id === user.currentLeagueId) ?? owned[0];
  if (!active) return "no-club";

  // Self-heal: if currentLeagueId pointed at a deleted league, snap it to the
  // first owned league so future loads avoid the lookup miss.
  if (user.currentLeagueId !== active.league.id) {
    user.currentLeagueId = active.league.id;
    await db.update(users).set({ currentLeagueId: active.league.id }).where(eq(users.id, user.id));
  }

  return {
    user,
    league: active.league,
    club: active.club,
    ownedLeagues: owned.map(({ club, league }) => ({
      leagueId: league.id,
      clubId: club.id,
      leagueName: league.name,
      clubName: club.name,
    })),
    isCommissioner: active.league.createdByUserId === user.id,
  };
});

export async function requireLeagueContext(): Promise<LeagueContext> {
  const ctx = await loadContext();
  if (ctx === "signed-out") redirect("/login");
  if (ctx === "no-club") redirect("/lobby");
  return ctx;
}

/**
 * Soft variant of requireLeagueContext used by global UI (top nav). Returns
 * null instead of redirecting when the user has no club yet, so the layout
 * can render around lobby pages without bouncing the user.
 */
export async function tryLeagueContext(): Promise<LeagueContext | null> {
  const ctx = await loadContext();
  return typeof ctx === "string" ? null : ctx;
}

/**
 * Switch the user's active league. The new id must be one the user owns a
 * club in (validated against the join). Used by the league switcher in the
 * navbar.
 */
export async function switchLeague(leagueId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const userId = await getSessionUserId();
  if (!userId) return { ok: false, error: "Oturum yok." };
  const owned = await db
    .select({ id: clubs.id })
    .from(clubs)
    .where(and(eq(clubs.ownerUserId, userId), eq(clubs.leagueId, leagueId)))
    .limit(1);
  if (owned.length === 0) {
    return { ok: false, error: "Bu ligin üyesi değilsin." };
  }
  await db
    .update(users)
    .set({ currentLeagueId: leagueId })
    .where(eq(users.id, userId));
  return { ok: true };
}
