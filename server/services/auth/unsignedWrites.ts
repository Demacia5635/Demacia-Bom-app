/**
 * Counting the extension's writes made without signing in (plan C, part 4):
 * kept in memory and added to MongoDB every 30 s (a publish makes hundreds),
 * shown on #/server for the last 7 days.
 */
import type { Request, Response } from "express";
import UnsignedWrite from "../../models/UnsignedWrite";
import { isConnected } from "../../db/connection";

const FLUSH_EVERY_MS = 30_000;
const SHOWN_DAYS = 7;
/**
 * Most distinct rows kept between two flushes, so at most this many new rows
 * a flush (security review H2b): further new kinds are only counted as dropped.
 */
export const MAX_ROWS_PER_FLUSH = 200;
/** A refused write's route: one fixed name, not the caller's path (H2b). */
export const REFUSED_ROUTE = "an extension route";

/** Where an unsigned write came from: the extension's Origin, or none, and the browser. */
export function sourceOf(origin: string | undefined, userAgent: string | undefined): string {
    const ua = userAgent ?? "";
    const browser = /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : "other browser";
    if (origin?.startsWith("chrome-extension://")) return "Chrome extension";
    if (origin?.startsWith("moz-extension://")) return "Firefox extension";
    return `no Origin (${browser})`;
}

/** A route without its IDs: the first three path segments, IDs as ":id". "POST /db/part/id". */
export function routeOf(method: string, path: string): string {
    const segments = path.split("/").filter(Boolean).slice(0, 3)
        .map((s) => (s.length > 20 || /\d/.test(s) || s.includes("%") ? ":id" : s));
    return `${method} /${segments.join("/")}`;
}

/** The X-Updated-By name as sent (URL-encoded), readable and short. */
export function whoOf(header: string | undefined): string {
    if (!header) return "";
    let name = header;
    try {
        name = decodeURIComponent(header);
    } catch {
        // not encoded: keep it as is
    }
    return name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100);
}

const pending = new Map<string, { day: string; source: string; route: string; who: string; outcome: string; count: number; lastAt: Date }>();

/**
 * Counts one unsigned write (in memory; added to the database within 30 s).
 * Call it while handling the request: the route is read from req.path, which
 * Express changes back to the full path once the request is done.
 * A REFUSED one (EXTENSION_SIGNIN=required) is counted by day and source
 * only, under a fixed route and no name (security review H2b): anyone can send
 * those, and their own X-Updated-By or path must not make new rows.
 */
export function countUnsignedWrite(req: Request, outcome: "allowed" | "refused", now = new Date()): void {
    const refused = outcome === "refused";
    const row = {
        day: now.toISOString().slice(0, 10),
        source: sourceOf(req.get("Origin"), req.get("User-Agent")),
        route: refused ? `${req.method === "DELETE" ? "DELETE" : "POST"} ${REFUSED_ROUTE}` : routeOf(req.method, req.path),
        who: refused ? "" : whoOf(req.get("X-Updated-By")),
        outcome,
    };
    addRow(row, now);
}

/**
 * An allowed unsigned write, counted only if it succeeds (a 2xx reply): a
 * write the route refuses (400, 404, 409...) or that fails changed nothing,
 * so it says nothing about who still writes with an old extension.
 */
export function countUnsignedWriteIfDone(req: Request, res: Response): void {
    const row = {
        source: sourceOf(req.get("Origin"), req.get("User-Agent")),
        route: routeOf(req.method, req.path),
        who: whoOf(req.get("X-Updated-By")),
        outcome: "allowed",
    };
    res.once("finish", () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return;
        const now = new Date();
        addRow({ day: now.toISOString().slice(0, 10), ...row }, now);
    });
}

/** New kinds of rows not kept since the last flush (over MAX_ROWS_PER_FLUSH). */
let dropped = 0;

function addRow(row: { day: string; source: string; route: string; who: string; outcome: string }, now: Date): void {
    const key = JSON.stringify(row);
    if (!pending.has(key) && pending.size >= MAX_ROWS_PER_FLUSH) {
        dropped++;
        return;
    }
    const entry = pending.get(key) ?? { ...row, count: 0, lastAt: now };
    entry.count++;
    entry.lastAt = now;
    pending.set(key, entry);
}

/** Adds the counts kept in memory to the database. */
export async function flushUnsignedWrites(): Promise<void> {
    if (!pending.size || !isConnected()) return;
    const rows = [...pending.values()];
    pending.clear();
    if (dropped) {
        console.warn(`[unsigned writes] ${dropped} write(s) of new kinds not counted: more than ${MAX_ROWS_PER_FLUSH} kinds in 30 s`);
        dropped = 0;
    }
    try {
        await UnsignedWrite.bulkWrite(rows.map(({ count, lastAt, ...key }) => ({
            updateOne: { filter: key, update: { $inc: { count }, $max: { lastAt } }, upsert: true },
        })), { ordered: false });
    } catch (err: any) {
        console.error("[unsigned writes] couldn't save the counts:", err?.message ?? err);
    }
}

setInterval(() => void flushUnsignedWrites(), FLUSH_EVERY_MS).unref();

/**
 * The last SHOWN_DAYS days (today included) for GET /admin/status: totals,
 * the last unsigned write, and the counts by source, by name and source, and by route.
 */
export async function unsignedWriteStats(now = new Date()) {
    await flushUnsignedWrites();
    const from = new Date(now.getTime() - (SHOWN_DAYS - 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const rows = await UnsignedWrite.find({ day: { $gte: from } }).lean<{ source: string; route: string; who: string; outcome: string; count: number; lastAt: Date }[]>();
    const group = (keyOf: (r: (typeof rows)[number]) => string) => {
        const totals = new Map<string, { count: number; lastAt: Date }>();
        for (const r of rows) {
            const t = totals.get(keyOf(r)) ?? { count: 0, lastAt: r.lastAt };
            t.count += r.count;
            if (r.lastAt > t.lastAt) t.lastAt = r.lastAt;
            totals.set(keyOf(r), t);
        }
        return [...totals].map(([key, t]) => ({ key, count: t.count, lastAt: t.lastAt.toISOString() })).sort((a, b) => b.count - a.count);
    };
    const last = rows.reduce<Date | null>((latest, r) => (!latest || r.lastAt > latest ? r.lastAt : latest), null);
    return {
        days: SHOWN_DAYS,
        total: rows.reduce((sum, r) => sum + r.count, 0),
        refused: rows.filter((r) => r.outcome === "refused").reduce((sum, r) => sum + r.count, 0),
        lastAt: last ? last.toISOString() : null,
        bySource: group((r) => r.source).map(({ key, ...v }) => ({ source: key, ...v })),
        // One row per name and source (a name that used two browsers has two rows).
        byWho: group((r) => JSON.stringify([r.who, r.source])).map(({ key, ...v }) => {
            const [who, source] = JSON.parse(key) as [string, string];
            return { who, source, ...v };
        }),
        byRoute: group((r) => r.route).map(({ key, ...v }) => ({ route: key, ...v })),
    };
}
