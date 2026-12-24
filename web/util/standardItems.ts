/**
 * Which saved records are bought (part type Standard or Purchased, #44), so
 * the website can keep them out of the made-items lists (Item Master, BOMs)
 * and show them on their own page (Standard items).
 *
 * The BOM extension saves a bought sub-assembly (a motor, a gearbox...) as a
 * BOM record with its part type, plus a part record with the same id. Records
 * saved before part types existed are typed by partTypeOf: Onshape Standard
 * Content is Standard, the old hand tick is Purchased, everything else
 * (a vendor alone too) Regular.
 */
import type { BomModel, PartModel } from "../../shared/util/misc/models";
import { isBoughtType } from "../../shared/util/parts/partType";

/** Engineer the extension writes for standard items (a stored value: designerText shows it as "Standard Item"). */
export { STANDARD_PART_ENGINEER } from "../../shared/util/parts/producer";


function isStandardPart(part: PartModel): boolean {
    return isBoughtType(part);
}

interface StandardSplit {
    /** Ids of standard parts. */
    standardPartIds: Set<string>;
    /** Ids of standard BOMs (bought sub-assemblies). */
    standardBomIds: Set<string>;
    /**
     * Ids of records used only inside standard BOMs: the insides of a bought
     * sub-assembly, saved by a publish from before it was marked standard.
     * Not made by the team either, so left out of the made-items lists too.
     */
    insideStandardIds: Set<string>;
}

export function splitStandard(boms: BomModel[], parts: PartModel[]): StandardSplit {
    const standardPartIds = new Set(parts.filter(isStandardPart).map((p) => p.id));
    const standardBomIds = new Set(
        boms
            .filter(
                (b) =>
                    // Its own type, or the part record saved with its id.
                    isBoughtType(b) || standardPartIds.has(b.id)
            )
            .map((b) => b.id)
    );

    // Parents of every part / sub-assembly.
    const parentsOf = new Map<string, Set<string>>();
    const addParent = (child: string, parent: string) => {
        if (child === parent) return;
        const set = parentsOf.get(child) ?? new Set<string>();
        set.add(parent);
        parentsOf.set(child, set);
    };
    for (const bom of boms) {
        for (const p of bom.parts ?? []) addParent(p.partID, bom.id);
        for (const s of bom.subAssemblies ?? []) addParent(s.bomID, bom.id);
    }

    // A record is inside standard when it has parents and every one of them is
    // standard or itself inside standard. Repeat until nothing changes (nested).
    const insideStandardIds = new Set<string>();
    const hidden = (id: string) => standardBomIds.has(id) || insideStandardIds.has(id);
    let changed = true;
    while (changed) {
        changed = false;
        for (const [child, parents] of parentsOf) {
            if (hidden(child)) continue;
            if ([...parents].every(hidden)) {
                insideStandardIds.add(child);
                changed = true;
            }
        }
    }

    return { standardPartIds, standardBomIds, insideStandardIds };
}

/** A record the team makes: neither standard nor only inside something standard. */
export function isMadeRecord(split: StandardSplit, id: string): boolean {
    return !split.standardPartIds.has(id) && !split.standardBomIds.has(id) && !split.insideStandardIds.has(id);
}
