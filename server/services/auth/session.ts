/**
 * The session after Google sign-in (the website's, and the extension's since
 * its own sign-in round): a token the server signs itself
 * (HMAC-SHA256 with SESSION_SECRET), sent back as `Authorization: Bearer`.
 * Stateless: changing SESSION_SECRET signs everyone out. Every request also
 * re-checks the email against the team list, so removing someone from it
 * takes effect within minutes, before the token expires.
 */
import { createHmac, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { SESSION_SECRET } from "../../config";
import { allowedAccount } from "./allowedEmails";

/** How long a sign-in lasts (the user's choice). */
export const SESSION_DAYS = 30;

/** Which app signed in: shown in the audit log, kept when the token is renewed. */
export type SessionClient = "website" | "extension";

export interface SessionUser {
    email: string;
    name: string;
    role: "member" | "admin";
    picture?: string;
    client: SessionClient;
}

const b64 = (data: string | Buffer) => Buffer.from(data).toString("base64url");
const sign = (body: string) => createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");

/** A token for this user, valid for SESSION_DAYS. */
export function createSession(user: SessionUser): { token: string; expiresAt: string } {
    const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
    const body = b64(JSON.stringify({ ...user, exp }));
    return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp).toISOString() };
}

/**
 * The user a token stands for now, or null: a bad signature, expired, or the
 * email no longer allowed. Name and role come from the list now (an edit to
 * the CSV or ADMIN_EMAIL shows at once).
 */
export function readSession(token: string): (SessionUser & { expiresAt: string }) | null {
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
    if (typeof payload.email !== "string" || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    const account = allowedAccount(payload.email);
    if (!account) return null;
    return {
        email: account.email,
        name: account.name || payload.name || account.email,
        role: account.role,
        ...(typeof payload.picture === "string" ? { picture: payload.picture } : {}),
        // Tokens from before the extension's sign-in are the website's.
        client: payload.client === "extension" ? "extension" : "website",
        expiresAt: new Date(payload.exp).toISOString(),
    };
}

/** Puts the signed-in user (if any) in res.locals.user. Never refuses anything itself. */
export function attachSession(req: Request, res: Response, next: NextFunction) {
    const header = req.get("Authorization") ?? "";
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (match) {
        const user = readSession(match[1]);
        if (user) res.locals.user = user;
        else res.locals.badToken = true;
    }
    next();
}
