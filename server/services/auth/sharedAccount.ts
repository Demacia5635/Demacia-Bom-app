/**
 * The team's shared Google account (TEAM_SHARED_EMAIL): signing in with it
 * gives a PENDING token, not a session. POST /auth/shared/name with that
 * token and a first name from the team list turns it into a session of that
 * member (role always "member", 12 hours from the Google sign-in), marked
 * actedVia "shared account" in the audit log, events, telemetry and
 * suppressed parts. The same route switches to another member from such a
 * session, without Google, within the same 12 hours.
 *
 * The pending token (Sec):
 * - its own format and key ("pending.<body>.<sig>", HMAC with a key derived
 *   from SESSION_SECRET for this use only), with typ / aud: readSession
 *   never accepts it, so it never sets res.locals.user anywhere;
 * - bound to the shared account's Google sub, 10 minutes, single use;
 * - from the extension: bound to the sign-in's nonce (its hash), which the
 *   pick must send again; a nonce signs in once.
 * Name pick limits, per pending token / sign-in and per IP: 10 wrong names in
 * 15 minutes; per Google account and per IP: 30 picks or switches an hour.
 *
 * The extension (its frozen 6.0.0 shell keeps only a 200's token, and can't
 * take a new one from the panel) gets a NAME-PENDING token instead, as a 200:
 * the same format and key with typ "shared-name-pending", lasting the
 * sign-in's 12 hours, not single use (the shell refreshes with it). Like the
 * pending token it is never a user: only POST /auth/shared/name and POST
 * /auth/refresh take it, every other signed-in route answers NAME_REQUIRED.
 * The sign-in's nonce is spent at sign-in. The pick is kept per sign-in
 * (services/auth/sharedPicks.ts), and refresh with any token of that sign-in
 * gives the picked member's session.
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import { SESSION_SECRET, SHARED_SESSIONS_SINCE, TEAM_SHARED_EMAIL } from "../../config";
import type { SessionClient } from "./session";
import { teamMembers } from "./allowedEmails";

/** How long a pending token lasts. */
export const PENDING_MS = 10 * 60 * 1000;
/** How long a picked session lasts, from the Google sign-in (never extended). */
export const SHARED_SESSION_MS = 12 * 60 * 60 * 1000;
/** Longest name accepted. */
export const MAX_NAME_LENGTH = 60;

const PREFIX = "pending";
const TYP = "shared-pending";
/** The extension's name-pending token (12 hours, reusable). */
const NAME_PENDING_TYP = "shared-name-pending";
const AUD = "/auth/shared/name";

export interface PendingSignIn {
    typ: typeof TYP | typeof NAME_PENDING_TYP;
    aud: typeof AUD;
    /** This pending token (single use). */
    jti: string;
    /** This sign-in: kept through the pick and every switch (the wrong-name limit's key). */
    sid: string;
    /** The shared account's Google subject. */
    sub: string;
    client: SessionClient;
    /** The Google sign-in time: the picked session ends SHARED_SESSION_MS after it. */
    authAt: number;
    /** The extension's sign-in nonce, hashed. */
    nh?: string;
    exp: number;
}

const pendingKey = () => createHmac("sha256", SESSION_SECRET).update("shared-account pending token").digest();
const signPending = (body: string) => createHmac("sha256", pendingKey()).update(body).digest("base64url");
export const hashNonce = (nonce: string) => createHash("sha256").update(nonce).digest("base64url");

/** A pending token for a shared-account Google sign-in. */
export function createPending(input: { sub: string; client: SessionClient; nonce?: string }, now = Date.now()): { token: string; expiresAt: string; pending: PendingSignIn } {
    const pending: PendingSignIn = {
        typ: TYP, aud: AUD, jti: randomUUID(), sid: randomUUID(), sub: input.sub, client: input.client, authAt: now,
        ...(input.nonce ? { nh: hashNonce(input.nonce) } : {}),
        exp: now + PENDING_MS,
    };
    const body = Buffer.from(JSON.stringify(pending)).toString("base64url");
    return { token: `${PREFIX}.${body}.${signPending(body)}`, expiresAt: new Date(pending.exp).toISOString(), pending };
}

/**
 * The extension's name-pending token for a shared-account Google sign-in
 * (client "extension"): until SHARED_SESSION_MS after the sign-in. Renewed
 * with the same sign-in (sid, sub, authAt) and end.
 */
export function createNamePending(input: { sub: string; sid?: string; authAt?: number }, now = Date.now()): { token: string; expiresAt: string; pending: PendingSignIn } {
    const authAt = input.authAt ?? now;
    const pending: PendingSignIn = {
        typ: NAME_PENDING_TYP, aud: AUD, jti: randomUUID(), sid: input.sid ?? randomUUID(), sub: input.sub, client: "extension", authAt,
        exp: authAt + SHARED_SESSION_MS,
    };
    const body = Buffer.from(JSON.stringify(pending)).toString("base64url");
    return { token: `${PREFIX}.${body}.${signPending(body)}`, expiresAt: new Date(pending.exp).toISOString(), pending };
}

/** True for the extension's 12-hour name-pending token (not single use). */
export const isNamePending = (pending: PendingSignIn) => pending.typ === NAME_PENDING_TYP;

/** Pending tokens already used for a pick (jti -> its expiry). */
const usedPending = new Map<string, number>();
/** Sign-in nonces already used (hash -> when it may be forgotten). */
const usedNonces = new Map<string, number>();
const MAX_REMEMBERED = 20_000;

function prune(map: Map<string, number>, now: number) {
    for (const [key, until] of map) if (until <= now) map.delete(key);
    // A flood can't grow it without limit: the oldest go first.
    while (map.size > MAX_REMEMBERED) map.delete(map.keys().next().value as string);
}

/** The pending sign-in a token stands for, or null (not one, bad signature, expired, used, or the feature is off). */
export function readPending(token: string, now = Date.now()): PendingSignIn | null {
    if (!SESSION_SECRET || !TEAM_SHARED_EMAIL) return null;
    const [prefix, body, signature, extra] = token.split(".");
    if (prefix !== PREFIX || !body || !signature || extra !== undefined) return null;
    const expected = Buffer.from(signPending(body));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    let p: Record<string, any>;
    try {
        p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    } catch {
        return null;
    }
    if ((p.typ !== TYP && p.typ !== NAME_PENDING_TYP) || p.aud !== AUD || typeof p.jti !== "string" || typeof p.sid !== "string" || typeof p.sub !== "string") return null;
    if (p.client !== "website" && p.client !== "extension") return null;
    if (typeof p.exp !== "number" || p.exp <= now || typeof p.authAt !== "number" || p.authAt < SHARED_SESSIONS_SINCE) return null;
    if (p.typ === NAME_PENDING_TYP) {
        // Only the extension's, and never past the sign-in's 12 hours.
        if (p.client !== "extension" || p.exp > p.authAt + SHARED_SESSION_MS) return null;
    } else if (usedPending.has(p.jti)) return null;
    return p as PendingSignIn;
}

/** Marks a pending token used: it can't pick again. */
export function consumePending(pending: PendingSignIn, now = Date.now()): void {
    prune(usedPending, now);
    usedPending.set(pending.jti, pending.exp);
}

/** True the first time a sign-in nonce is seen (in the last 2 hours: longer than a Google ID token lives), false after. */
export function firstUseOfNonce(nonce: string, now = Date.now()): boolean {
    prune(usedNonces, now);
    const key = hashNonce(nonce);
    if (usedNonces.has(key)) return false;
    usedNonces.set(key, now + 2 * 60 * 60 * 1000);
    return true;
}

/**
 * A typed name, cleaned: NFC, whitespace collapsed, trimmed. null when it
 * isn't text, has control characters, is empty or longer than MAX_NAME_LENGTH.
 */
export function cleanName(raw: unknown): string | null {
    if (typeof raw !== "string" || /\p{Cc}/u.test(raw)) return null;
    const name = raw.normalize("NFC").replace(/\s+/gu, " ").trim();
    if (!name || name.length > MAX_NAME_LENGTH) return null;
    return name;
}

/** How names are compared: plain strings, lower case (Hebrew has no case, so it's compared as written). */
const key = (name: string) => name.toLowerCase();

export type PickResult =
    | { member: { email: string; name: string } }
    | { ambiguous: string[] }
    | { none: true };

/**
 * The team member a typed name stands for: a whole name on the list, else the
 * first word of one, in any capitalization. Never the shared account's own
 * row, nor a row without a name. Several -> ambiguous (their full names).
 */
export function pickMember(typed: string): PickResult {
    const wanted = key(typed);
    const members = teamMembers()
        .map((m) => ({ email: m.email, name: cleanName(m.name) ?? "" }))
        .filter((m) => m.name && m.email !== TEAM_SHARED_EMAIL);
    const byFullName = members.filter((m) => key(m.name) === wanted);
    const found = byFullName.length ? byFullName : members.filter((m) => key(m.name.split(" ")[0]) === wanted);
    if (found.length === 1) return { member: found[0] };
    if (found.length === 0) return { none: true };
    return { ambiguous: [...new Set(found.map((m) => m.name))].sort((a, b) => a.localeCompare(b)) };
}

/** Hits per key in a sliding window, in memory. */
class Window {
    private hits = new Map<string, number[]>();
    constructor(private readonly limit: number, private readonly windowMs: number) {}
    private recent(key: string, now: number): number[] {
        const kept = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
        if (kept.length) this.hits.set(key, kept);
        else this.hits.delete(key);
        return kept;
    }
    /** Seconds until one more is allowed for every key given (0 = now). */
    waitSeconds(keys: string[], now = Date.now()): number {
        let wait = 0;
        for (const k of keys) {
            const kept = this.recent(k, now);
            if (kept.length >= this.limit) wait = Math.max(wait, Math.ceil((kept[kept.length - this.limit] + this.windowMs - now) / 1000));
        }
        return wait;
    }
    add(keys: string[], now = Date.now()): void {
        for (const k of keys) this.hits.set(k, [...this.recent(k, now), now]);
        while (this.hits.size > MAX_REMEMBERED) this.hits.delete(this.hits.keys().next().value as string);
    }
    clear(): void {
        this.hits.clear();
    }
}

/** 10 wrong names per 15 minutes, per sign-in (sid) and per IP. */
export const wrongNames = new Window(10, 15 * 60 * 1000);
/** 30 picks or switches an hour, per Google account (sub) and per IP. */
export const picks = new Window(30, 60 * 60 * 1000);
