/**
 * POST /db/part/resolve: which saved part each Onshape part is (a part is its
 * catalog number, catalogNumbers.ts). The panel sends every part of the tree
 * it loads, with the number Onshape shows for it:
 *   { items: [{ key: "<documentID_wvmType_wvmID_elementID_partID>", catalogNumber?: "2714-1102" }] }
 * and gets, in the same order:
 *   { results: [{ record: <part> | null, matchedBy: "catalogNumber" | "id" | "onshapeID" | null }] }
 * Each item is matched by, in this order:
 * 1. its catalog number: the made part whose catalogKey it is (one indexed
 *    $in query; no text matching);
 * 2. its key: the record with that id (bought parts and parts without a
 *    number keep their Onshape key as identity);
 * 3. its key: the record whose onshapeID is that part (document, element and
 *    part ID): a part re-linked to a new Onshape ID whose number was cleared
 *    since.
 * Read-only and open, like POST /ids; at most 500 items per request. Without
 * a session it costs 1 read plus 1 per 25 items (services/limits/readLimiter.ts).
 */
import type { NextFunction, Request, Response } from "express";
import Part from "../../models/Part";
import { RECORD_ID } from "../../lib/onshapeIds";
import { catalogKeyOf, catalogKeyQuery, normalizeCatalogNumber, preferredOf } from "../../lib/catalogNumbers";

type Rec = Record<string, any>;
type MatchedBy = "catalogNumber" | "id" | "onshapeID";

export const MAX_RESOLVE_ITEMS = 500;
const MAX_CATALOG_NUMBER = 200;

interface Item { key: string; catalogKey: string }

/** The items, or the reason the body is refused. */
function parseItems(body: unknown): Item[] | string {
    const items = (body as Rec | null)?.items;
    if (!Array.isArray(items)) return "items must be a list of { key, catalogNumber? }";
    if (items.length > MAX_RESOLVE_ITEMS) return `At most ${MAX_RESOLVE_ITEMS} items per request`;
    const parsed: Item[] = [];
    for (const item of items) {
        const key = (item as Rec | null)?.key;
        const number = (item as Rec | null)?.catalogNumber;
        if (typeof key !== "string" || !RECORD_ID.test(key)) return "Each item's key must be documentID_wvmType_wvmID_elementID_partID (Onshape IDs)";
        if (number !== undefined && number !== null && (typeof number !== "string" || number.length > MAX_CATALOG_NUMBER)) {
            return `Each item's catalogNumber must be text of at most ${MAX_CATALOG_NUMBER} characters`;
        }
        parsed.push({ key, catalogKey: normalizeCatalogNumber(number) });
    }
    return parsed;
}

/** "doc|element|part" of a record key (documentID_wvmType_wvmID_elementID_partID). */
function partOf(key: string): { documentID: string; elementID: string; partID: string } {
    const [documentID, , , elementID, ...rest] = key.split("_");
    return { documentID, elementID, partID: rest.join("_") };
}
const partKey = (p: { documentID?: string; elementID?: string; partID?: string } | null | undefined) =>
    p?.documentID && p.elementID && p.partID ? `${p.documentID}|${p.elementID}|${p.partID}` : "";

export async function resolveParts(req: Request, res: Response, next: NextFunction) {
    try {
        const items = parseItems(req.body);
        if (typeof items === "string") return res.status(400).json({ message: items, fields: ["items"] });
        if (items.length === 0) return res.status(200).json({ results: [] });

        // 1. By catalog number (made parts only, so catalogKeyOf must match).
        const keys = [...new Set(items.map((item) => item.catalogKey).filter(Boolean))];
        const byNumber = new Map<string, Rec>();
        if (keys.length > 0) {
            const groups = new Map<string, Rec[]>();
            for (const part of await Part.find(catalogKeyQuery(keys)).lean<Rec[]>()) {
                const key = catalogKeyOf(part);
                if (key && keys.includes(key)) groups.set(key, [...(groups.get(key) ?? []), part]);
            }
            for (const [key, parts] of groups) byNumber.set(key, preferredOf(parts)!);
        }

        // 2. By id, for the rest.
        const rest = items.filter((item) => !byNumber.has(item.catalogKey));
        const byId = new Map<string, Rec>();
        if (rest.length > 0) {
            for (const part of await Part.find({ id: { $in: [...new Set(rest.map((item) => item.key))] } }).lean<Rec[]>()) byId.set(part.id, part);
        }

        // 3. By the Onshape part a record is linked to now.
        const left = rest.filter((item) => !byId.has(item.key));
        const byOnshape = new Map<string, Rec>();
        if (left.length > 0) {
            const wanted = [...new Map(left.map((item) => [partKey(partOf(item.key)), partOf(item.key)])).values()];
            const found = await Part.find({
                $or: wanted.map((p) => ({ "onshapeID.documentID": p.documentID, "onshapeID.elementID": p.elementID, "onshapeID.partID": p.partID })),
            }).lean<Rec[]>();
            const groups = new Map<string, Rec[]>();
            for (const part of found) {
                const key = partKey(part.onshapeID);
                if (key) groups.set(key, [...(groups.get(key) ?? []), part]);
            }
            for (const [key, parts] of groups) byOnshape.set(key, preferredOf(parts)!);
        }

        const results = items.map((item): { record: Rec | null; matchedBy: MatchedBy | null } => {
            const numbered = item.catalogKey ? byNumber.get(item.catalogKey) : undefined;
            if (numbered) return { record: numbered, matchedBy: "catalogNumber" };
            const own = byId.get(item.key);
            if (own) return { record: own, matchedBy: "id" };
            const linked = byOnshape.get(partKey(partOf(item.key)));
            if (linked) return { record: linked, matchedBy: "onshapeID" };
            return { record: null, matchedBy: null };
        });
        return res.status(200).json({ results });
    } catch (err) {
        return next(err);
    }
}
