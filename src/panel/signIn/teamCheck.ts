/**
 * The extension is for members of Demacia 5635's Onshape team only (Chrome
 * and Firefox). After the Onshape sign-in check, the panel asks Onshape
 * (GET /api/teams, with the user's own session) which teams the signed-in
 * user belongs to. Not in the team: a blocking screen, and no calls to our
 * server (telemetry included). A "yes" is remembered for a day per Onshape
 * user; a "no" is asked again on every open, so someone just added gets in.
 * Client-side only: the server can't verify Onshape membership.
 */
import { onshapeJson } from "../onshape/onshapeDirect";

/** "Demacia 5635 main" (the user's choice: just this one team). */
export const DEMACIA_TEAM_ID = "6673e44f1b37244a3a110249";

const CACHE_KEY = "demacia-bom:team-member";
const CACHE_MS = 24 * 60 * 60 * 1000;
/** Pages of teams read at most (a user in more teams than this isn't checked further). */
const MAX_PAGES = 10;

interface TeamsPage {
  items?: { id?: string }[];
  next?: string | null;
}

/** A "yes" for this Onshape user from the last day. */
export function memberRemembered(userId: string, now = Date.now()): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null") as { userId?: string; at?: number } | null;
    return !!saved && saved.userId === userId && typeof saved.at === "number" && now - saved.at < CACHE_MS && saved.at <= now;
  } catch {
    return false;
  }
}

function rememberMember(userId: string, now = Date.now()): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, at: now }));
  } catch {
    // Not remembered: checked again next time.
  }
}

function forgetMember(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Nothing to forget.
  }
}

/** Onshape's `next` link as a path for onshapeJson (which adds the server and "/api"). */
export function nextPath(next: string): string | null {
  try {
    const url = new URL(next);
    const path = url.pathname.replace(/^\/api(?=\/)/, "");
    return path.startsWith("/") ? path + url.search : null;
  } catch {
    return null;
  }
}

/**
 * Whether the signed-in Onshape user (`userId`, from /users/sessioninfo) is
 * in Demacia's team. Throws when Onshape doesn't answer (the panel shows it
 * with "Check again"; nothing is let through meanwhile).
 */
export async function isDemaciaTeamMember(userId: string): Promise<boolean> {
  if (userId && memberRemembered(userId)) return true;
  let path: string | null = "/teams?limit=100";
  for (let page = 0; path && page < MAX_PAGES; page++) {
    const reply: TeamsPage | null = await onshapeJson<TeamsPage>(path);
    if ((reply?.items ?? []).some((team) => team?.id === DEMACIA_TEAM_ID)) {
      if (userId) rememberMember(userId);
      return true;
    }
    path = reply?.next ? nextPath(reply.next) : null;
  }
  forgetMember();
  return false;
}
