/**
 * POST /db/part/resolve: which saved part each Onshape part is (a part is its
 * catalog number, catalogNumbers.ts). The panel sends every part of the tree
 * it loads, with the number Onshape shows for it:
 *   { items: [{ key: "<documentID_wvmType_wvmID_elementID_partID>", catalogNumber?: "2714-1102", configuration?: "Size=M5" }] }
 * and gets, in the same order:
 *   { results: [{ record: <part> | null, matchedBy: "catalogNumber" | "id" | "onshapeID" | null }] }
 * Each item is matched by, in this order:
 * 1. its catalog number: the made part whose catalogKey it is (one indexed
 *    $in query; no text matching);
 * 2. its key: the record with that id (bought parts and parts without a
 *    number keep their Onshape key as identity);
 * 3. its key: the record whose onshapeID is that part (document, element and
 *    part ID): a part re-linked to a new Onshape ID whose number was cleared
 *    since. An item with a configuration (a size of a configured part, sent
 *    normalised by the panel; its key may end in "_c" + 8 hex, dropped here)
 *    matches only a record with that same onshapeID.configuration, so sizes
 *    never share a record; records without one never match it this way. An
 *    item without one ("" or absent) matches only records without one (all
 *    those saved before), so a default row never lands on a size's record.
 * Read-only and open, like POST /ids; at most 500 items per request. Without
 * a session it costs 1 read plus 1 per 25 items (services/limits/readLimiter.ts).
 */
import type { NextFunction, Request, Response } from "express";
import Part from "../../models/Part";
import { isConfiguration, MAX_CONFIGURATION, RECORD_ID } from "../../lib/onshapeIds";
import { catalogKeyOf, catalogKeyQuery, normalizeCatalogNumber, preferredOf } from "../../lib/catalogNumbers";

type Rec = Record<string, any>;
type MatchedBy = "catalogNumber" | "id" | "onshapeID";

const MAX_RESOLVE_ITEMS = 500;
const MAX_CATALOG_NUMBER = 200;

interface Item { key: string; catalogKey: string; configuration: string }

/** The items, or the reason the body is refused. */
function parseItems(body: unknown): Item[] | string {
    const items = (body as Rec | null)?.items;
    if (!Array.isArray(items)) return "items must be a list of { key, catalogNumber? }";
    if (items.length > MAX_RESOLVE_ITEMS) return `At most ${MAX_RESOLVE_ITEMS} items per request`;
    const parsed: Item[] = [];
    for (const item of items) {
        const key = (item as Rec | null)?.key;
        const number = (item as Rec | null)?.catalogNumber;
        const configuration = (item as Rec | null)?.configuration;
        if (typeof key !== "string" || !RECORD_ID.test(key)) return "Each item's key must be documentID_wvmType_wvmID_elementID_partID (Onshape IDs)";
        if (number !== undefined && number !== null && (typeof number !== "string" || number.length > MAX_CATALOG_NUMBER)) {
            return `Each item's catalogNumber must be text of at most ${MAX_CATALOG_NUMBER} characters`;
        }
        if (configuration !== undefined && configuration !== null && !isConfiguration(configuration)) {
            return `Each item's configuration must be text of at most ${MAX_CONFIGURATION} characters, without control characters`;
        }
        parsed.push({ key, catalogKey: normalizeCatalogNumber(number), configuration: configuration ?? "" });
    }
    return parsed;
}

/** A configured part's record-ID ending: "_c" + 8 hex after the Onshape part ID. */
const CONFIG_SUFFIX = /_c[0-9a-f]{8}$/;

/** "doc|element|part" of an item's key (documentID_wvmType_wvmID_elementID_partID[_cXXXXXXXX]). */
function partOf(item: Item): { documentID: string; elementID: string; partID: string } {
    const [documentID, , , elementID, ...rest] = item.key.split("_");
    const partID = rest.join("_");
    return { documentID, elementID, partID: item.configuration ? partID.replace(CONFIG_SUFFIX, "") : partID };
}
/** What an item is looked up by in step 3: with its configuration when it has one. */
const lookupKey = (item: Item) => (item.configuration ? `${partKey(partOf(item))}|c|${item.configuration}` : partKey(partOf(item)));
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
            const wanted = [...new Map(left.map((item) => [partKey(partOf(item)), partOf(item)])).values()];
            const found = await Part.find({
                $or: wanted.map((p) => ({ "onshapeID.documentID": p.documentID, "onshapeID.elementID": p.elementID, "onshapeID.partID": p.partID })),
            }).lean<Rec[]>();
            const groups = new Map<string, Rec[]>();
            const add = (key: string, part: Rec) => groups.set(key, [...(groups.get(key) ?? []), part]);
            for (const part of found) {
                const key = partKey(part.onshapeID);
                if (!key) continue;
                const configuration = part.onshapeID.configuration;
                // Configured items: only the record of that configuration;
                // unconfigured items: only records without one.
                if (typeof configuration === "string" && configuration) add(`${key}|c|${configuration}`, part);
                else add(key, part);
            }
            for (const [key, parts] of groups) byOnshape.set(key, preferredOf(parts)!);
        }

        const results = items.map((item): { record: Rec | null; matchedBy: MatchedBy | null } => {
            const numbered = item.catalogKey ? byNumber.get(item.catalogKey) : undefined;
            if (numbered) return { record: numbered, matchedBy: "catalogNumber" };
            const own = byId.get(item.key);
            if (own) return { record: own, matchedBy: "id" };
            const linked = byOnshape.get(lookupKey(item));
            if (linked) return { record: linked, matchedBy: "onshapeID" };
            return { record: null, matchedBy: null };
        });
        return res.status(200).json({ results });
    } catch (err) {
        return next(err);
    }
}
