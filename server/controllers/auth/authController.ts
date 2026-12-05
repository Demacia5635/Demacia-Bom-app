/**
 * Google sign-in for the website and the extension (services/auth/session.ts,
 * services/auth/allowedEmails.ts). Both send a Google ID token and get the same
 * kind of session token; the extension's says client "extension".
 */
import type { NextFunction, Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { GOOGLE_SIGNIN_CLIENT_IDS, SESSION_SECRET } from "../../config";
import { allowedAccount } from "../../services/auth/allowedEmails";
import { createSession, type SessionClient } from "../../services/auth/session";

// google-auth-library (pinned to the version @googleapis/drive uses): checks Google's
// signature with its published keys (cached), and the audience, issuer and expiry.
const verifier = new OAuth2Client();

const signInConfigured = () => GOOGLE_SIGNIN_CLIENT_IDS.length > 0 && !!SESSION_SECRET;

/** A nonce as the extension makes it: 16-128 URL-safe characters. */
const NONCE = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * What's wrong with a sign-in request's own fields, or null:
 * client is "website" (the default) or "extension"; the extension must send
 * the nonce it put in its Google request (launchWebAuthFlow), the website may.
 */
export function signInRequestProblem(body: Record<string, unknown> | undefined): { message: string; fields: string[] } | null {
    const credential = body?.credential;
    if (typeof credential !== "string" || !credential) return { message: "credential (the Google ID token) is required", fields: ["credential"] };
    const client = body?.client ?? "website";
    if (client !== "website" && client !== "extension") return { message: 'client must be "website" or "extension"', fields: ["client"] };
    const nonce = body?.nonce;
    if (nonce !== undefined && (typeof nonce !== "string" || !NONCE.test(nonce))) return { message: "nonce must be 16-128 letters, digits, _ or -", fields: ["nonce"] };
    if (client === "extension" && nonce === undefined) return { message: "The extension's sign-in needs the nonce it sent to Google", fields: ["nonce"] };
    return null;
}

/**
 * Whether a verified Google ID token's claims may sign in: a verified email,
 * and, when a nonce was sent, the same nonce inside the token (so a token
 * caught on its way can't be used by someone else).
 */
export function idTokenAccepted(payload: Record<string, any> | undefined, nonce: string | undefined): boolean {
    if (!payload?.email || payload.email_verified !== true) return false;
    if (nonce !== undefined && payload.nonce !== nonce) return false;
    return true;
}

/**
 * POST /api/auth/google { credential, client?, nonce? }: the Google ID token
 * from the website's "Sign in with Google" or the extension's sign-in.
 * 200 { token, expiresAt, user }, or 400, 401 BAD_CREDENTIAL, or 403
 * NOT_ALLOWED (not on the team list).
 */
export async function signInWithGoogle(req: Request, res: Response, next: NextFunction) {
    try {
        if (!signInConfigured()) return res.status(503).json({ message: "Sign-in isn't set up on the server yet." });
        const problem = signInRequestProblem(req.body);
        if (problem) return res.status(400).json(problem);
        const credential: string = req.body.credential;
        const client: SessionClient = req.body.client === "extension" ? "extension" : "website";
        const nonce: string | undefined = req.body.nonce;
        let payload: Record<string, any> | undefined;
        try {
            const ticket = await verifier.verifyIdToken({ idToken: credential, audience: GOOGLE_SIGNIN_CLIENT_IDS });
            payload = ticket.getPayload() as Record<string, any> | undefined;
        } catch {
            payload = undefined;
        }
        if (!payload || !idTokenAccepted(payload, nonce)) {
            return res.status(401).json({ code: "BAD_CREDENTIAL", message: "Google sign-in failed. Try again." });
        }
        const account = allowedAccount(payload.email);
        if (!account) {
            return res.status(403).json({
                code: "NOT_ALLOWED",
                message: "This Google account isn't on the team list. Ask the team admin to add it.",
                email: String(payload.email).toLowerCase(),
            });
        }
        const user = {
            email: account.email,
            name: account.name || payload.name || account.email,
            role: account.role,
            ...(typeof payload.picture === "string" ? { picture: payload.picture } : {}),
            client,
        };
        const { token, expiresAt } = createSession(user);
        console.log(`[sign-in ${res.locals.requestId}] ${user.role} signed in (${client})`);
        return res.status(200).json({ token, expiresAt, user });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/refresh (Authorization: Bearer <token>): a fresh token for
 * the same person and app, while the token is valid and the email is still
 * on the team list, so a sign-in lasts as long as it's used.
 * 200 { token, expiresAt, user }, or 401 SIGN_IN_REQUIRED.
 */
export function refreshSession(req: Request, res: Response) {
    const current = res.locals.user;
    if (!current) return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    const { expiresAt: _old, ...user } = current;
    const { token, expiresAt } = createSession(user);
    return res.status(200).json({ token, expiresAt, user });
}

/** GET /api/auth/me: the signed-in user, or 401 SIGN_IN_REQUIRED (no token, expired, or no longer allowed). */
export function getMe(req: Request, res: Response) {
    const user = res.locals.user;
    if (!user) return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    const { expiresAt, ...rest } = user;
    return res.status(200).json({ user: rest, expiresAt });
}
