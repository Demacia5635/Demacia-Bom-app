/**
 * Who may call what (the user's rules for the website's Google sign-in):
 * - open: reading BOMs and parts (and images, health) with the
 *   client secret, signed in or not;
 * - signed in: everything else a team member does (every write, every
 *   work-order route including reads, /db/health);
 * - admin routes: decided by checkAdmin (an admin session, or x-admin-secret);
 * - the Chrome extension keeps today's rights on the routes it uses, with
 *   only the client secret, until its own sign-in round.
 *
 * Telling the extension from the website: the browser sets the Origin header
 * and a page can't fake it, so the website's requests always carry its own
 * origin. A request counts as the extension's when its Origin is an
 * extension origin (our chrome-extension:// id, or any moz-extension://) or
 * when it has NO Origin (the user's decision, so Firefox works whatever it
 * sends); a browser page always sends its Origin on these calls.
 * KNOWN LIMIT (accepted by the user until the extension signs in): outside a
 * browser, a script can send any Origin, and the client secret is public in
 * the website's code, so a script can still use the extension's routes.
 * The extension's own sign-in (plan C) closes it: with EXTENSION_SIGNIN=
 * required, the extension's routes need a session too.
 */
import type { NextFunction, Request, Response } from "express";
import { EXTENSION_SIGNIN, isAllowedOrigin } from "../config";
import { countUnsignedWrite, countUnsignedWriteIfDone } from "../services/auth/unsignedWrites";

type Access = "open" | "extension" | "admin" | "member";

const FIREFOX_EXTENSION = /^moz-extension:\/\/[0-9a-z-]+\/?$/i;

/** Our Chrome extension (in ALLOWED_ORIGINS) or any Firefox extension (a random id per install). */
export function isExtensionOrigin(origin: string | undefined): boolean {
    if (!origin) return false;
    if (FIREFOX_EXTENSION.test(origin)) return true;
    return origin.startsWith("chrome-extension://") && isAllowedOrigin(origin);
}

/** What a request needs, by method and path (inside /api). */
function accessOf(method: string, path: string): Access {
    const p = path.replace(/\/+$/, "") || "/";
    // Admin routes check the admin session or secret themselves.
    if (p.startsWith("/admin") || p.startsWith("/drive/organize") || p.startsWith("/db/part/orphans")
        || p === "/db/part/revisions/init" || p === "/db/part/revisions/dates" || (method === "GET" && p.startsWith("/telemetry"))) return "admin";
    if (p === "/" || p.startsWith("/auth/")) return "open";
    if (method === "GET") {
        if (p.startsWith("/db/bom") || p.startsWith("/db/part") || p.startsWith("/drive/file/id/") || p === "/db") return "open";
        return "member";
    }
    // Read-only batch lookups.
    if (method === "POST" && (p === "/db/bom/ids" || p === "/db/part/ids" || p === "/db/part/resolve")) return "open";
    // The writes the extension makes today.
    if (method === "POST" && (p.startsWith("/db/bom/id/") || p.startsWith("/db/bom/d/") || p.startsWith("/db/part/id/")
        || p.startsWith("/drive/file/name/") || p.startsWith("/drive/staging/") || p === "/telemetry/events")) return "extension";
    if (method === "DELETE" && (p.startsWith("/db/part/id/") || p.startsWith("/drive/file/id/") || p.startsWith("/drive/staging/"))) return "extension";
    return "member";
}

/** The sign-in gate, after checkAuth (the client secret and origin). */
export function requireAccess(req: Request, res: Response, next: NextFunction) {
    const access = accessOf(req.method, req.path);
    if (access === "open" || access === "admin") return next();
    if (res.locals.user) return next();
    // A shared-account sign-in without its name yet: never a session, and never
    // the extension's old unsigned rights either.
    if (res.locals.namePending) {
        return res.status(401).json({ code: "NAME_REQUIRED", message: "You signed in with the team's shared account: enter your first name to continue." });
    }
    const origin = req.get("Origin");
    if (access === "extension" && (!origin || isExtensionOrigin(origin))) {
        // The old rights, without signing in, are counted for #/server (plan C);
        // with EXTENSION_SIGNIN=required they're gone.
        if (EXTENSION_SIGNIN === "required") {
            countUnsignedWrite(req, "refused");
            return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in to the extension to do this. If it has no sign-in, update it first." });
        }
        // Counted once it succeeds: a write the route refuses changed nothing.
        countUnsignedWriteIfDone(req, res);
        return next();
    }
    return res.status(401).json({ code: "SIGN_IN_REQUIRED", message: "Sign in with Google to do this." });
}
