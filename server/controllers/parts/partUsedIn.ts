/**
 * POST /db/part/usedIn  body: { ids: [...] }  ->  { [partId]: [{ id, name, catalogNumber }] }
 * The BOMs whose own parts list has each part (not through sub-assemblies),
 * sorted by name: the extension's Part Studio "Publish to BOM" cards show
 * "In Gripper, Wrist". Every asked ID gets a key (an empty list when no BOM
 * lists it). One query, on Bom's parts.partID index. Members only (access.ts).
 */
import type { NextFunction, Request, Response } from "express";
import Bom from "../../models/Bom";

const MAX_IDS = 500;
const MAX_ID_LENGTH = 200;

type BomRef = { id: string; name: string; catalogNumber: string };

export async function getPartsUsedIn(req: Request, res: Response, next: NextFunction) {
    try {
        const ids: unknown = req.body?.ids;
        if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && id !== "" && id.length <= MAX_ID_LENGTH))
            return res.status(400).json({ message: `ids must be a list of part IDs (each 1-${MAX_ID_LENGTH} characters)`, fields: ["ids"] });
        if (ids.length > MAX_IDS) return res.status(400).json({ message: `At most ${MAX_IDS} ids per request`, fields: ["ids"] });
        const asked = [...new Set(ids as string[])];
        const usedIn = new Map<string, BomRef[]>(asked.map((id) => [id, []]));
        if (asked.length > 0) {
            const boms = await Bom.find(
                { "parts.partID": { $in: asked } },
                { _id: 0, id: 1, name: 1, catalogNumber: 1, "parts.partID": 1 },
            ).lean<{ id: string; name?: string; catalogNumber?: string; parts?: { partID?: string }[] }[]>();
            for (const bom of boms) {
                const ref = { id: bom.id, name: bom.name ?? "", catalogNumber: bom.catalogNumber ?? "" };
                for (const partID of new Set((bom.parts ?? []).map((p) => p?.partID))) {
                    if (typeof partID === "string") usedIn.get(partID)?.push(ref);
                }
            }
            for (const list of usedIn.values()) list.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
        }
        // fromEntries defines each key as data, so an ID like "__proto__" stays a plain key.
        return res.status(200).json(Object.fromEntries(usedIn));
    } catch (err) {
        return next(err);
    }
}
