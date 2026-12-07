/**
 * The session after Google sign-in (the website's, and the extension's since
 * its own sign-in round): a token the server signs itself
 * (HMAC-SHA256 with SESSION_SECRET), sent back as `Authorization: Bearer`.
 * Stateless: changing SESSION_SECRET signs everyone out. Every request also
 * re-checks the email against the team list, so removing someone from it
 * takes effect within minutes, before the token expires.
 *
 * A session picked on the team's shared account (services/auth/sharedAccount.ts)
 * carries `shared` { authAt, sid, sub }: it is always a plain member, ends
 * SHARED_SESSION_MS after the Google sign-in whatever renews it, and is
 * marked actedVia "shared account".
 */
import { createHmac, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { SESSION_SECRET, SHARED_SESSIONS_SINCE, TEAM_SHARED_EMAIL } from "../../config";
import { allowedAccount, onTeamList } from "./allowedEmails";
import { SHARED_SESSION_MS, readPending } from "./sharedAccount";
import { runWithContext } from "../records/requestContext";

/** How long a sign-in lasts (the user's choice). */
const SESSION_DAYS = 30;

/** Which app signed in: shown in the audit log, kept when the token is renewed. */
export type SessionClient = "website" | "extension";

/** What actedVia says for a session picked on the shared account. */
export const SHARED_ACTED_VIA = "shared account";

/** A shared-account session's sign-in: when Google said yes, which sign-in, and the shared account's Google subject. */
export interface SharedSignIn {
    authAt: number;
    sid: string;
    sub: string;
}

interface SessionUser {
    email: string;
    name: string;
    role: "member" | "admin";
    picture?: string;
    client: SessionClient;
    /** Only for a session picked on the team's shared account. */
    shared?: SharedSignIn;
}

const b64 = (data: string | Buffer) => Buffer.from(data).toString("base64url");
const sign = (body: string) => createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");

/** A token for this user: valid for SESSION_DAYS, or a shared-account session until SHARED_SESSION_MS after its Google sign-in. */
export function createSession(user: SessionUser): { token: string; expiresAt: string } {
    const exp = user.shared ? user.shared.authAt + SHARED_SESSION_MS : Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
    const { email, name, role, picture, client, shared } = user;
    const body = b64(JSON.stringify({ email, name, role, ...(picture ? { picture } : {}), client, ...(shared ? { shared } : {}), exp }));
    return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp).toISOString() };
}

/** A shared-account sign-in as stored in a token, if well-formed and still allowed. */
function sharedSignInOf(value: unknown, now: number): SharedSignIn | null {
    const s = value as Partial<SharedSignIn> | null;
    if (!s || typeof s !== "object" || typeof s.authAt !== "number" || typeof s.sid !== "string" || typeof s.sub !== "string") return null;
    if (!TEAM_SHARED_EMAIL || s.authAt < SHARED_SESSIONS_SINCE || now >= s.authAt + SHARED_SESSION_MS) return null;
    return { authAt: s.authAt, sid: s.sid, sub: s.sub };
}

/**
 * The user a token stands for now, or null: a bad signature, expired, or the
 * email no longer allowed. Name and role come from the list now (an edit to
 * the CSV or ADMIN_EMAIL shows at once). A shared-account session is always a
 * member, and needs TEAM_SHARED_EMAIL still set and the member still a row of
 * the list. The shared address itself is never a session.
 */
export function readSession(token: string): (SessionUser & { expiresAt: string; actedVia?: string }) | null {
    if (!SESSION_SECRET) return null;
    const [body, signature, extra] = token.split(".");
    if (!body || !signature || extra !== undefined) return null;
    const expected = Buffer.from(sign(body));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    let payload: Record<string, any>;
    try {
        payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    } catch {
        return null;
    }
    const now = Date.now();
    if (typeof payload.email !== "string" || typeof payload.exp !== "number" || payload.exp < now) return null;
    if (payload.typ !== undefined) return null; // another kind of token (e.g. a pending one)
    const account = allowedAccount(payload.email);
    if (!account) return null;
    if (TEAM_SHARED_EMAIL && account.email === TEAM_SHARED_EMAIL) return null;
    let shared: SharedSignIn | null = null;
    if (payload.shared !== undefined) {
        shared = sharedSignInOf(payload.shared, now);
        if (!shared || !onTeamList(account.email)) return null;
    }
    return {
        email: account.email,
        name: account.name || payload.name || account.email,
        // Picked on the shared account: always a plain member, even the admin's own row.
        role: shared ? "member" : account.role,
        ...(typeof payload.picture === "string" ? { picture: payload.picture } : {}),
        // Tokens from before the extension's sign-in are the website's.
        client: payload.client === "extension" ? "extension" : "website",
        ...(shared ? { shared, actedVia: SHARED_ACTED_VIA } : {}),
        expiresAt: new Date(payload.exp).toISOString(),
    };
}

/** The user as the sign-in routes reply: no shared-account internals. */
export function publicUser(user: SessionUser & { actedVia?: string }) {
    return {
        email: user.email,
        name: user.name,
        role: user.role,
        ...(user.picture ? { picture: user.picture } : {}),
        client: user.client,
        ...(user.actedVia ? { actedVia: user.actedVia } : {}),
    };
}

/**
 * Puts the signed-in user (if any) in res.locals.user. Never refuses anything
 * itself. A shared-account pending token is never a user: it only sets
 * res.locals.namePending (requireAccess answers NAME_REQUIRED). The rest of
 * the request knows the user's actedVia (the audit log and events read it).
 */
export function attachSession(req: Request, res: Response, next: NextFunction) {
    const header = req.get("Authorization") ?? "";
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (match) {
        const user = readSession(match[1]);
        if (user) res.locals.user = user;
        else {
            const pending = readPending(match[1]);
            if (pending) {
                res.locals.namePending = true;
                // For the two auth routes that take it (shared/name, refresh).
                res.locals.pendingSignIn = pending;
            } else res.locals.badToken = true;
        }
    }
    runWithContext({ actedVia: res.locals.user?.actedVia }, next);
}
