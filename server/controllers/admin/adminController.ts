/** The data behind the website's admin pages (routes/adminRoutes.ts). */
import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import Event from "../../models/Event";
import AuditEntry from "../../models/AuditEntry";
import Part from "../../models/Part";
import { isOpenOrder, loadOrderLines } from "../workOrders/workOrderSummary";
import { EXTENSION_SIGNIN, SERVER_VERSION, STARTED_AT } from "../../config";
import { isConnected } from "../../db/connection";
import { adminLockouts, isPrivateAddress } from "../../middleware/auth";
import { drive } from "../../services/drive/driveClient";
import { listJobs } from "../../services/drive/driveOrganizer";
import { requestTimes } from "../../services/records/requestStats";
import { imageCacheStats } from "../../services/drive/imageCache";
import { unsignedWriteStats } from "../../services/auth/unsignedWrites";
import { pendingDeleteCount } from "../workOrders/workOrderDeletes";

/** Drive's answer, kept for a minute (each check is a Drive request). */
const DRIVE_CHECK_MS = 60_000;
let driveStatus: { checkedAt: number; result: Record<string, unknown> } | null = null;

async function driveConnection() {
    if (!driveStatus || Date.now() - driveStatus.checkedAt > DRIVE_CHECK_MS) {
        driveStatus = { checkedAt: Date.now(), result: await drive.checkConnection() };
    }
    return { ...driveStatus.result, checkedAt: new Date(driveStatus.checkedAt).toISOString() };
}

/** GET /api/admin/status: how the server is doing (#/server). */
export async function getServerStatus(req: Request, res: Response, next: NextFunction) {
    try {
        return res.status(200).json({
            version: SERVER_VERSION,
            startedAt: STARTED_AT,
            uptimeSeconds: Math.round(process.uptime()),
            database: { connected: isConnected() },
            drive: await driveConnection(),
            organizeJobs: listJobs(),
            lockouts: adminLockouts(),
            requests: requestTimes(),
            imageCache: imageCacheStats(),
            // "optional" or "required" (EXTENSION_SIGNIN), and the extension's
            // writes without signing in, last 7 days (plan C).
            extensionSignIn: EXTENSION_SIGNIN,
            unsignedWrites: await unsignedWriteStats().catch(() => null),
            // #/deletes: work orders waiting for the admin (M4).
            pendingDeletes: await pendingDeleteCount().catch(() => null),
            // Security review L1: is "trust proxy" (TRUST_PROXY_HOPS) right? ip
            // must be the caller's own public IP (ipIsPrivate false);
            // forwardedFor is the chain Render sent.
            proxyCheck: { trustProxyHops: req.app.get("trust proxy"), ip: req.ip, ipIsPrivate: isPrivateAddress(req.ip ?? ""), forwardedFor: req.get("x-forwarded-for") ?? null },
        });
    } catch (err) {
        return next(err);
    }
}

const MAX_EVENTS = 200;

/** An event as the pages get it: its id is its database id (also the `before` cursor). */
const eventOut = ({ _id, ...event }: Record<string, any>): Record<string, any> & { id: string } => ({ id: String(_id), ...event });

/** Newest first, `limit` (1-200, default 50) events, older than `before` and of `kind` when given. */
async function readEvents(req: Request, kind?: string) {
    const limit = Math.min(MAX_EVENTS, Math.max(1, Number(req.query.limit) || 50));
    const filter: Record<string, unknown> = {};
    if (kind) filter.kind = kind;
    const before = typeof req.query.before === "string" ? req.query.before : "";
    if (before) {
        if (!mongoose.isValidObjectId(before)) return null;
        filter._id = { $lt: new mongoose.Types.ObjectId(before) };
    }
    const found = await Event.find(filter).sort({ _id: -1 }).limit(limit + 1).lean<Record<string, any>[]>();
    const events = found.slice(0, limit).map(eventOut);
    return { events, next: found.length > limit ? events[events.length - 1].id : null };
}

/** GET /api/admin/events?limit=&before=&kind= (#/activity): newest first; next = the `before` for the following page. */
export async function getEvents(req: Request, res: Response, next: NextFunction) {
    try {
        const kind = typeof req.query.kind === "string" && req.query.kind ? req.query.kind : undefined;
        const page = await readEvents(req, kind);
        if (!page) return res.status(400).json({ message: "before must be an event id", fields: ["before"] });
        return res.status(200).json(page);
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/admin/revisions?limit=&before= (#/revisions): the revision bumps,
 * newest first, each with the part now and the open work orders (not 100%
 * finished, as #/production counts) that contain it, with its status there,
 * whatever that status is.
 */
export async function getRevisions(req: Request, res: Response, next: NextFunction) {
    try {
        const page = await readEvents(req, "part.revision");
        if (!page) return res.status(400).json({ message: "before must be an event id", fields: ["before"] });
        const partIDs = [...new Set(page.events.map((e) => e.record?.id).filter(Boolean))] as string[];
        const [parts, orders] = await Promise.all([
            Part.find({ id: { $in: partIDs } }, { id: 1, name: 1, catalogNumber: 1, revision: 1 }).lean<Record<string, any>[]>(),
            page.events.length ? loadOrderLines() : Promise.resolve([]),
        ]);
        const partsByID = new Map(parts.map((p) => [p.id, p]));
        // partID -> the open work orders that contain it.
        const openByPart = new Map<string, { id: string; serialNumber?: number; name?: string; status: string; method: string }[]>();
        for (const { wo, lines } of orders) {
            if (!lines || !isOpenOrder(lines)) continue;
            for (const line of lines) {
                if (!partIDs.includes(line.partID)) continue;
                const list = openByPart.get(line.partID) ?? [];
                list.push({ id: wo.id, ...(Number.isInteger(wo.serialNumber) ? { serialNumber: wo.serialNumber } : {}), name: wo.name, status: line.status, method: line.method });
                openByPart.set(line.partID, list);
            }
        }
        const items = page.events.map((event) => {
            const id = event.record?.id as string;
            const part = partsByID.get(id);
            return {
                event,
                part: { id, name: part?.name ?? event.record?.name, catalogNumber: part?.catalogNumber, revisionNow: part?.revision },
                openWorkOrders: openByPart.get(id) ?? [],
            };
        });
        return res.status(200).json({ items, next: page.next });
    } catch (err) {
        return next(err);
    }
}

/** Extension saves by one person less than this far apart are one publish. */
const PUBLISH_GAP_MS = 2 * 60 * 1000;
const MAX_AUDIT = 500;

/**
 * GET /api/admin/audit?limit=&before=&who=&recordId=&collection=&grouped=1:
 * the audit log, newest first (every write: who, how, what, before -> after).
 * grouped=1 folds a publish (consecutive extension entries by the same person,
 * less than 2 minutes apart) into one group.
 */
export async function getAudit(req: Request, res: Response, next: NextFunction) {
    try {
        const limit = Math.min(MAX_AUDIT, Math.max(1, Number(req.query.limit) || 100));
        const filter: Record<string, unknown> = {};
        for (const key of ["who", "recordId", "collection"] as const) {
            const value = req.query[key];
            if (typeof value === "string" && value) filter[key] = value;
        }
        const before = typeof req.query.before === "string" ? req.query.before : "";
        if (before) {
            if (!mongoose.isValidObjectId(before)) return res.status(400).json({ message: "before must be an audit entry id", fields: ["before"] });
            filter._id = { $lt: new mongoose.Types.ObjectId(before) };
        }
        const found = await AuditEntry.find(filter).sort({ _id: -1 }).limit(limit + 1).lean<Record<string, any>[]>();
        const entries = found.slice(0, limit).map(({ _id, ...entry }): Record<string, any> & { id: string } => ({ id: String(_id), ...entry }));
        const nextCursor = found.length > limit ? entries[entries.length - 1].id : null;
        if (req.query.grouped !== "1" && req.query.grouped !== "true") return res.status(200).json({ entries, next: nextCursor });

        // Newest first: a publish's entries are next to each other.
        const groups: Record<string, any>[] = [];
        for (const entry of entries) {
            const last = groups[groups.length - 1];
            const at = new Date(entry.at).getTime();
            if (entry.via === "extension" && last?.kind === "publish" && last.who === entry.who && last.lastAt - at < PUBLISH_GAP_MS) {
                last.entries.push(entry);
                last.from = entry.at;
                last.lastAt = at;
                continue;
            }
            if (entry.via === "extension") groups.push({ kind: "publish", who: entry.who, from: entry.at, to: entry.at, lastAt: at, entries: [entry] });
            else groups.push({ kind: "entry", entry });
        }
        return res.status(200).json({
            groups: groups.map(({ lastAt: _lastAt, ...g }) => (g.kind === "publish" ? { ...g, count: g.entries.length } : g)),
            next: nextCursor,
        });
    } catch (err) {
        return next(err);
    }
}
