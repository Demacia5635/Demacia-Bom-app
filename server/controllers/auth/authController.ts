/**
 * Google sign-in for the website and the extension (services/auth/session.ts,
 * services/auth/allowedEmails.ts). Both send a Google ID token and get the same
 * kind of session token; the extension's says client "extension".
 * The team's shared account (TEAM_SHARED_EMAIL) gets a pending token instead,
 * turned into a member's session by POST /auth/shared/name
 * (services/auth/sharedAccount.ts); the extension gets a 12-hour name-pending
 * token as a 200, and its pick is kept per sign-in for POST /auth/refresh
 * (services/auth/sharedPicks.ts).
 */
import type { NextFunction, Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { GOOGLE_SIGNIN_CLIENT_IDS, SESSION_SECRET, TEAM_SHARED_EMAIL } from "../../config";
import { allowedAccount } from "../../services/auth/allowedEmails";
import { createSession, publicUser, readSession, SHARED_ACTED_VIA, type SessionClient, type SharedSignIn } from "../../services/auth/session";
import {
    MAX_NAME_LENGTH, cleanName, consumePending, createNamePending, createPending, firstUseOfNonce, hashNonce, isNamePending, pickMember, picks,
    wrongNames, type PendingSignIn,
} from "../../services/auth/sharedAccount";
import { pickOf, savePick } from "../../services/auth/sharedPicks";
import { limitKey } from "../../middleware/auth";
import { recordEvent } from "../../services/records/events";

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
        // The team's shared account: never a session of its own; a name comes first.
        if (TEAM_SHARED_EMAIL && String(payload.email).toLowerCase() === TEAM_SHARED_EMAIL) return sharedSignIn(res, payload, client, nonce);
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
 * A Google sign-in with the team's shared account: 403 NAME_REQUIRED with a
 * pending token (10 minutes, single use) for POST /auth/shared/name. 403, not
 * 200, so a client that doesn't know the name step shows the message instead
 * of keeping a token that works nowhere. Its nonce signs in once.
 * The extension instead: 200 with a name-pending token (12 hours) and
 * user.namePending, since its frozen shell keeps only a 200's token.
 */
function sharedSignIn(res: Response, payload: Record<string, any>, client: SessionClient, nonce: string | undefined) {
    if (typeof payload.sub !== "string" || !payload.sub) {
        return res.status(401).json({ code: "BAD_CREDENTIAL", message: "Google sign-in failed. Try again." });
    }
    if (nonce !== undefined && !firstUseOfNonce(nonce)) {
        return res.status(401).json({ code: "BAD_CREDENTIAL", message: "This sign-in was already used. Sign in again." });
    }
    if (client === "extension") {
        const { token, expiresAt } = createNamePending({ sub: payload.sub });
        console.log(`[sign-in ${res.locals.requestId}] shared account signed in (extension): name pending`);
        return res.status(200).json({ token, expiresAt, user: namePendingUser() });
    }
    const { token, expiresAt } = createPending({ sub: payload.sub, client, nonce });
    console.log(`[sign-in ${res.locals.requestId}] shared account signed in (${client}): name required`);
    return res.status(403).json({
        code: "NAME_REQUIRED",
        message: "You signed in with the team's shared account: enter your first name to continue.",
        pendingToken: token,
        expiresAt,
    });
}

/** The user of an extension's name-pending session, as the sign-in routes reply. */
const namePendingUser = () => ({ email: TEAM_SHARED_EMAIL, name: "", role: "member" as const, client: "extension" as const, namePending: true });

/**
 * POST /api/auth/shared/name { name, nonce? } (Authorization: Bearer <pending
 * token, or a session picked on the shared account>): the member this name
 * stands for (pickMember). With a pending token: the pick (the token is then
 * used up; from the extension, `nonce` must be its sign-in's). With a shared
 * session: switch person, keeping the sign-in's 12 hours.
 * 200 { token, expiresAt, user }; 400 BAD_NAME / NAME_NOT_FOUND; 409
 * NAME_AMBIGUOUS { matches }; 401 SIGN_IN_REQUIRED (no or a dead token, or the
 * extension's nonce doesn't match); 403 NOT_SHARED_ACCOUNT (a normal
 * session); 429 TOO_MANY_TRIES; 503 when the shared account isn't set up.
 * The extension's (a name-pending token, or a session picked in the
 * extension): no nonce (spent at sign-in), and the pick is kept for its
 * sign-in, so POST /auth/refresh with the token its shell holds gives that
 * member; 503 PICK_NOT_SAVED when it can't be kept.
 */
export function pickSharedName(req: Request, res: Response, next: NextFunction) {
    pickName(req, res).catch(next);
}

async function pickName(req: Request, res: Response) {
    if (!signInConfigured() || !TEAM_SHARED_EMAIL) return res.status(503).json({ message: "The team's shared account isn't set up on the server." });
    const pending: PendingSignIn | null = res.locals.pendingSignIn ?? null;
    const current = res.locals.user;
    let signIn: SharedSignIn;
    let client: SessionClient;
    if (pending) {
        signIn = { authAt: pending.authAt, sid: pending.sid, sub: pending.sub };
        client = pending.client;
    } else if (current?.shared) {
        signIn = current.shared;
        client = current.client;
    } else if (current) {
        return res.status(403).json({ code: "NOT_SHARED_ACCOUNT", message: "Only a sign-in with the team's shared account picks a name." });
    } else {
        return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    }

    const ip = limitKey(req);
    const tooMany = (seconds: number) => {
        res.setHeader("Retry-After", String(seconds));
        return res.status(429).json({ code: "TOO_MANY_TRIES", message: `Too many tries. Try again in ${Math.ceil(seconds / 60)} minute(s).` });
    };
    const wrongWait = wrongNames.waitSeconds([`sid:${signIn.sid}`, `ip:${ip}`]);
    if (wrongWait) return tooMany(wrongWait);
    const pickWait = picks.waitSeconds([`sub:${signIn.sub}`, `ip:${ip}`]);
    if (pickWait) return tooMany(pickWait);

    const name = cleanName(req.body?.name);
    if (!name) return res.status(400).json({ code: "BAD_NAME", message: `Type your first name (up to ${MAX_NAME_LENGTH} characters).`, fields: ["name"] });
    // The extension's pick belongs to its own sign-in: the same nonce again
    // (its name-pending token spent the nonce at sign-in).
    if (pending?.nh !== undefined && !isNamePending(pending)) {
        const nonce = req.body?.nonce;
        if (typeof nonce !== "string" || hashNonce(nonce) !== pending.nh) {
            return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "This sign-in doesn't match. Sign in again." });
        }
    }

    const result = pickMember(name);
    if ("none" in result) {
        wrongNames.add([`sid:${signIn.sid}`, `ip:${ip}`]);
        return res.status(400).json({ code: "NAME_NOT_FOUND", message: `No team member is called "${name}". Type your first name as on the team list.`, fields: ["name"] });
    }
    if ("ambiguous" in result) {
        const same = result.ambiguous.length === 1 || new Set(result.ambiguous.map((n) => n.toLowerCase())).size < result.ambiguous.length;
        return res.status(409).json({
            code: "NAME_AMBIGUOUS",
            message: same
                ? `Several team members are listed as "${result.ambiguous[0]}". Ask the team admin to tell them apart on the team list.`
                : `Several team members are called ${name}: pick yours, or type your full name.`,
            matches: result.ambiguous,
        });
    }

    const member = result.member;
    const kept = client === "extension" && (!pending || isNamePending(pending));
    // From the name-pending token, the one picked before (if any) is who switches.
    const before = kept && pending ? (await pickOf(signIn))?.name : undefined;
    if (pending && !isNamePending(pending)) consumePending(pending);
    picks.add([`sub:${signIn.sub}`, `ip:${ip}`]);
    if (kept && !(await savePick(signIn, member))) {
        return res.status(503).json({ code: "PICK_NOT_SAVED", message: "Your name couldn't be saved just now. Try again in a minute." });
    }
    const user = { email: member.email, name: member.name, role: "member" as const, client, shared: signIn };
    const { token, expiresAt } = createSession(user);
    const switched = pending ? (before !== member.name ? before : undefined) : current?.name;
    recordEvent(switched === undefined
        ? { kind: "auth.sharedPick", who: member.name, actedVia: SHARED_ACTED_VIA, message: `${member.name} signed in on the team's shared account`, details: { client } }
        : { kind: "auth.sharedSwitch", who: member.name, actedVia: SHARED_ACTED_VIA, message: `${switched} switched to ${member.name} on the team's shared account`, details: { from: switched, to: member.name, client } });
    console.log(`[sign-in ${res.locals.requestId}] shared account: ${switched === undefined ? "picked" : `switched from "${switched}" to`} "${member.name}" (${client})`);
    return res.status(200).json({ token, expiresAt, user: publicUser({ ...user, actedVia: SHARED_ACTED_VIA }) });
}

/** A pending shared-account token where a session is needed: say a name is missing. */
const nameRequired = (res: Response) =>
    res.status(401).json({ code: "NAME_REQUIRED", message: "You signed in with the team's shared account: enter your first name to continue." });

/**
 * POST /api/auth/refresh (Authorization: Bearer <token>): a fresh token for
 * the same person and app, while the token is valid and the email is still
 * on the team list, so a sign-in lasts as long as it's used. A shared-account
 * session keeps its end (12 hours from its Google sign-in).
 * The extension's shared-account tokens (a name-pending one, or a picked
 * session): the member last picked on that Google sign-in, if any and still
 * on the list; else the same session (a name-pending one stays name-pending,
 * 200, so the shell keeps it and the panel asks for the name).
 * 200 { token, expiresAt, user }, or 401 SIGN_IN_REQUIRED / NAME_REQUIRED.
 */
export function refreshSession(req: Request, res: Response, next: NextFunction) {
    refresh(res).catch(next);
}

async function refresh(res: Response) {
    const current = res.locals.user;
    const pending: PendingSignIn | undefined = res.locals.pendingSignIn;
    if (!current) {
        if (pending && isNamePending(pending)) {
            const signIn = { authAt: pending.authAt, sid: pending.sid, sub: pending.sub };
            const picked = await pickedSession(signIn);
            if (picked) return res.status(200).json(picked);
            const { token, expiresAt } = createNamePending(signIn);
            return res.status(200).json({ token, expiresAt, user: namePendingUser() });
        }
        if (res.locals.namePending) return nameRequired(res);
        return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    }
    if (current.shared && current.client === "extension") {
        const picked = await pickedSession(current.shared, current.email);
        if (picked) return res.status(200).json(picked);
    }
    const { expiresAt: _old, actedVia: _via, ...user } = current;
    const { token, expiresAt } = createSession(user);
    return res.status(200).json({ token, expiresAt, user: publicUser(current) });
}

/**
 * The session of the member picked in the extension on this sign-in, as a
 * refresh replies, or null: no pick (or it can't be read), the same member as
 * `except`, or the member is no longer allowed (readSession's checks).
 */
async function pickedSession(signIn: SharedSignIn, except?: string) {
    const pick = await pickOf(signIn);
    if (!pick || pick.email === except) return null;
    const { token, expiresAt } = createSession({ email: pick.email, name: pick.name, role: "member", client: "extension", shared: signIn });
    const user = readSession(token);
    return user ? { token, expiresAt, user: publicUser(user) } : null;
}

/** GET /api/auth/me: the signed-in user, or 401 SIGN_IN_REQUIRED (no token, expired, or no longer allowed) / NAME_REQUIRED. */
export function getMe(req: Request, res: Response) {
    const user = res.locals.user;
    if (!user) {
        if (res.locals.namePending) return nameRequired(res);
        return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google." });
    }
    return res.status(200).json({ user: publicUser(user), expiresAt: user.expiresAt });
}
