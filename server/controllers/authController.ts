/** Google sign-in for the website (services/session.ts, services/allowedEmails.ts). */
import type { NextFunction, Request, Response } from "express";
import { google } from "googleapis";
import { GOOGLE_SIGNIN_CLIENT_ID, SESSION_SECRET } from "../config";
import { allowedAccount } from "../services/allowedEmails";
import { createSession } from "../services/session";

// googleapis' own google-auth-library (no extra package): checks Google's
// signature with its published keys (cached), and the audience, issuer and expiry.
const verifier = new google.auth.OAuth2();

export const signInConfigured = () => !!GOOGLE_SIGNIN_CLIENT_ID && !!SESSION_SECRET;

/**
 * POST /api/auth/google { credential }: the Google ID token from the
 * website's "Sign in with Google". 200 { token, expiresAt, user }, or 401
 * BAD_CREDENTIAL, or 403 NOT_ALLOWED (not on the team list).
 */
export async function signInWithGoogle(req: Request, res: Response, next: NextFunction) {
    try {
        if (!signInConfigured()) return res.status(503).json({ message: "Sign-in isn't set up on the server yet." });
        const credential = req.body?.credential;
        if (typeof credential !== "string" || !credential) {
            return res.status(400).json({ message: "credential (the Google ID token) is required", fields: ["credential"] });
        }
        let payload: Record<string, any> | undefined;
        try {
            const ticket = await verifier.verifyIdToken({ idToken: credential, audience: GOOGLE_SIGNIN_CLIENT_ID });
            payload = ticket.getPayload() as Record<string, any> | undefined;
        } catch {
            payload = undefined;
        }
        if (!payload?.email || payload.email_verified !== true) {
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
        };
        const { token, expiresAt } = createSession(user);
        console.log(`[sign-in ${res.locals.requestId}] ${user.role} signed in`);
        return res.status(200).json({ token, expiresAt, user });
    } catch (err) {
        return next(err);
    }
}

/** GET /api/auth/me: the signed-in user, or 401 SIGN_IN_REQUIRED (no token, expired, or no longer allowed). */
export function getMe(req: Request, res: Response) {
    const user = res.locals.user;
    if (!user) return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    const { expiresAt, ...rest } = user;
    return res.status(200).json({ user: rest, expiresAt });
}
