// The API's access check: allowed browser origins plus the client secret.
import { timingSafeEqual } from "crypto";
import { BlockList, isIPv4, isIPv6 } from "node:net";
import { NextFunction, Request, Response } from "express";
import { ADMIN_SECRET, isAllowedOrigin, CLIENT_SECRET as CLIENT_SECRET_KEY } from "../config";
import { recordEvent } from "../services/records/events";

const SECRET = Buffer.from(CLIENT_SECRET_KEY);
const ADMIN = Buffer.from(ADMIN_SECRET);

/** Compares in constant time, so response timing doesn't reveal the secret. */
function matches(value: unknown, secret: Buffer): boolean {
  if (typeof value !== "string" || secret.length === 0) return false;
  const given = Buffer.from(value);
  return given.length === secret.length && timingSafeEqual(given, secret);
}
const isClientSecret = (value: unknown) => matches(value, SECRET);

// Guessing the admin secret: every wrong try waits a second, and too many
// wrong tries lock the admin routes for a while (429, even for the right
// secret), per client IP: req.ip can't be faked any more (L1), so one
// address's guesses no longer lock everyone (security review L1). A much
// higher overall net (1,000 in 15 minutes, i.e. many addresses guessing)
// locks only addresses that have guessed wrong themselves in that time, so
// the admin who hasn't is never locked out by others. In memory: a restart
// forgets them.
const WRONG_TRY_DELAY_MS = 1000;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_WRONG_PER_IP = 10;
const MAX_WRONG_OVERALL = 1000;
const wrongTries = new Map<string, { count: number; last: number }>();
const OVERALL = "*";

/**
 * The client's IP, for the admin-secret guard and the write limiter: Express's
 * req.ip with "trust proxy" 1 (app.ts), i.e. the address Render's proxy saw.
 * Not the first X-Forwarded-For entry, which the client can set itself
 * (security review L1).
 */
export function clientIP(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * The key every per-IP limit counts by (admin-secret lock, writes, uploads,
 * reads, unknown files, downloads): an IPv4 address as is (also when written
 * as ::ffff:a.b.c.d), an IPv6 address by its /64 network, since one home or
 * server gets a whole /64 and could otherwise rotate through it.
 */
/** Private, loopback, link-local or shared (CGNAT) addresses: never a real client behind Render. */
const PRIVATE = new BlockList();
for (const [net, prefix] of [["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["127.0.0.0", 8], ["169.254.0.0", 16], ["100.64.0.0", 10], ["0.0.0.0", 8]] as const) PRIVATE.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [["fc00::", 7], ["fe80::", 10], ["::1", 128], ["::", 128]] as const) PRIVATE.addSubnet(net, prefix, "ipv6");

export function isPrivateAddress(ip: string): boolean {
  const v4 = limitKeyOf(ip);
  if (isIPv4(v4)) return PRIVATE.check(v4, "ipv4");
  if (isIPv6(ip)) return PRIVATE.check(ip.split("%")[0], "ipv6");
  return true; // "unknown": not a usable client address either.
}

export function limitKey(req: Request): string {
  return limitKeyOf(clientIP(req));
}

export function limitKeyOf(ip: string): string {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return ip;
  // Expand "::" to the missing zero groups, then keep the first four.
  const [head, tail = ""] = ip.toLowerCase().split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = ip.includes("::") && tail ? tail.split(":") : [];
  // An embedded IPv4 tail (e.g. 64:ff9b::1.2.3.4) is two groups; only the first four matter.
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** The wrong tries of `key` in the current window (an older window is forgotten). */
function triesOf(key: string, now: number) {
  const entry = wrongTries.get(key);
  if (entry && now - entry.last > LOCK_WINDOW_MS) wrongTries.delete(key);
  return wrongTries.get(key)?.count ?? 0;
}

function recordWrongTry(key: string, now: number) {
  const entry = wrongTries.get(key) ?? { count: 0, last: now };
  entry.count++;
  entry.last = now;
  wrongTries.set(key, entry);
  // Keep the map small: forget windows that have ended.
  if (wrongTries.size > 1000) for (const [k] of wrongTries) triesOf(k, now);
}

/**
 * The admin routes (on top of checkAuth). Allowed:
 * - signed in on the website as ADMIN_EMAIL (an admin session), or
 * - the x-admin-secret header (curl, scripts, the website's backup unlock).
 * A signed-in member without the secret gets 403 ADMIN_ONLY. Otherwise, a
 * missing or wrong secret answers 404 (after a second), as if the route
 * didn't exist; after 10 wrong tries from one IP within 15 minutes, every try
 * from that IP gets 429, even with the right secret, until 15 minutes pass
 * without one. Past 1,000 wrong tries overall, so do the IPs with any wrong try.
 */
export function checkAdmin(req: Request, res: Response, next: NextFunction) {
  const user = res.locals.user;
  if (user?.role === "admin") return next();
  if (user && req.headers["x-admin-secret"] === undefined) {
    return res.status(403).json({ code: "ADMIN_ONLY", message: "Only the team admin can open this." });
  }
  const now = Date.now();
  const ip = limitKey(req);
  const mine = triesOf(ip, now);
  const locked = mine >= MAX_WRONG_PER_IP || (mine > 0 && triesOf(OVERALL, now) >= MAX_WRONG_OVERALL);
  if (!locked && matches(req.headers["x-admin-secret"], ADMIN)) {
    wrongTries.delete(ip);
    return next();
  }
  recordWrongTry(ip, now);
  recordWrongTry(OVERALL, now);
  if (triesOf(ip, now) === MAX_WRONG_PER_IP) {
    recordEvent({ kind: "admin.locked", message: `Admin pages locked for 15 minutes for IP ${ip} after ${MAX_WRONG_PER_IP} wrong admin secrets`, details: { ip } });
  }
  if (locked) {
    console.warn(`>>> [ADMIN LOCKED] Too many wrong admin secrets (IP ${ip}): ${req.method} ${req.originalUrl}`);
    return res.status(429).json({ message: "Too many wrong admin secrets. Try again in 15 minutes." });
  }
  setTimeout(() => {
    res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found` });
  }, WRONG_TRY_DELAY_MS);
}

/** The IPs with wrong admin secrets in the current 15 minutes (for #/server). */
export function adminLockouts() {
  const now = Date.now();
  return [...wrongTries]
    .filter(([key]) => key !== OVERALL && triesOf(key, now) > 0)
    .map(([ip, { count, last }]) => ({
      ip,
      wrongTries: count,
      lastAt: new Date(last).toISOString(),
      ...(count >= MAX_WRONG_PER_IP ? { lockedUntil: new Date(last + LOCK_WINDOW_MS).toISOString() } : {}),
    }));
}

/** GET /api/admin/check: 204 when x-admin-secret is right (after checkAdmin); for the website's admin unlock. */
export function adminCheck(req: Request, res: Response) {
  return res.status(204).send();
}

export function checkAuth(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;

  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }

  // The public health check, GET /api, needs no secret. (There used to be an
  // "/auth" bypass, matched anywhere in the URL - even "?x=/auth" skipped the
  // secret. The auth routes are gone, and so is the bypass.)
  if (req.path === '/') return next();

  const clientSecret = req.headers['x-client-secret'];

  // Never match an empty secret (config.ts already refuses to start without one).
  if (!CLIENT_SECRET_KEY || !isClientSecret(clientSecret)) {
    console.warn(`>>> [AUTH FAILED] Blocked route missing/invalid client secret: ${req.originalUrl}`);
    return res.status(401).json({ message: 'Invalid or missing client secrets' });
  }

  return next();
}
