/**
 * The audit entry and event for every production file moved to Drive's
 * trash (security review D2: by, actedVia, the file's label and part).
 * actedVia is added by recordAudit / recordEvent from the request.
 */
import type { Request, Response } from "express";
import { recordAudit } from "../records/audit";
import { recordEvent, whoOf } from "../records/events";

type Rec = Record<string, any>;

export function recordTrash(req: Request, res: Response, file: Rec, who: string | undefined, why: string): void {
    const name = file.driveName || file.label || file._id;
    recordAudit(req, res, {
        action: "update", collection: "productionFile", recordId: file._id, recordName: name,
        changes: [{ field: "trash", before: null, after: `Obsolete, moved to Drive's trash (${why}): ${file.label || name}, part ${file.partID}` }],
    });
    recordEvent({
        kind: "productionFile.trash", who,
        record: file.workOrderID ? { kind: "workOrder", id: file.workOrderID } : { kind: "part", id: file.partID },
        message: `${whoOf(who)} marked ${file.label || name} obsolete; it was moved to Drive's trash`,
        details: { fileId: file._id, label: file.label ?? "", partID: file.partID, ...(file.workOrderID ? { workOrderID: file.workOrderID } : {}), kind: file.kind, why },
    });
}
