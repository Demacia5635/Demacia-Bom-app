/**
 * What Onshape IDs look like, checked before they reach a query or a regular
 * expression (security review H1): a crafted value must never act as a
 * database operator or a runaway regex.
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Onshape document, workspace / version / microversion and element IDs. */
const ONSHAPE_ID = /^[0-9a-f]{24}$/;
const WVM_TYPE = /^[wvm]$/;
/**
 * A part ID or BOM table ID: short, letters, digits and _ . : + = - /, no
 * spaces, "$" or control characters. Onshape part IDs use "+" and "/" (e.g.
 * "J/D"); the extension URL-encodes them in paths and Express decodes them
 * into req.params. A "/" is harmless here: these IDs are only ever compared
 * as plain strings, and escaped when they go into a regular expression.
 */
const ENTITY_CHARS = "[A-Za-z0-9_.:+=/-]{1,100}";
export const ENTITY_ID = new RegExp(`^${ENTITY_CHARS}$`);
/** A part or BOM record ID: documentID_wvmType_wvmID_elementID_entityID. */
export const RECORD_ID = new RegExp(`^[0-9a-f]{24}_[wvm]_[0-9a-f]{24}_[0-9a-f]{24}_${ENTITY_CHARS}$`);

const text = (value: unknown): value is string => typeof value === "string";

/**
 * A part's Onshape configuration, as the panel sends it: decoded, parameters
 * sorted, "" for the default. Plain text of at most 500 characters without
 * control characters (C0, DEL, C1) or bidi controls (U+200E/F, U+202A-E,
 * U+2066-9); only ever compared as a whole string.
 */
export const MAX_CONFIGURATION = 500;
export const isConfiguration = (value: unknown): value is string =>
    text(value) && value.length <= MAX_CONFIGURATION && !/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(value);

/** An onshapeID object (document, workspace type and ID, element) with valid values. */
export function isOnshapeKey(value: unknown): value is { documentID: string; wvmType: string; wvmID: string; elementID: string } {
    if (!value || typeof value !== "object") return false;
    const key = value as Record<string, unknown>;
    return text(key.documentID) && ONSHAPE_ID.test(key.documentID)
        && text(key.wvmType) && WVM_TYPE.test(key.wvmType)
        && text(key.wvmID) && ONSHAPE_ID.test(key.wvmID)
        && text(key.elementID) && ONSHAPE_ID.test(key.elementID);
}

/** Also the entity (partID / bomID) when the object carries one. */
function entityOk(value: Record<string, unknown>, field: "partID" | "bomID"): boolean {
    return value[field] === undefined || value[field] === "" || (text(value[field]) && ENTITY_ID.test(value[field]));
}

/** A request body's onshapeID: absent, or valid (else the save is refused). A part's may carry its configuration. */
export function validBodyOnshapeID(value: unknown, entity: "partID" | "bomID"): boolean {
    if (value === undefined || value === null) return true;
    if (!isOnshapeKey(value) || !entityOk(value as Record<string, unknown>, entity)) return false;
    const configuration = (value as Record<string, unknown>).configuration;
    if (configuration === undefined) return true;
    return entity === "partID" && isConfiguration(configuration);
}

/** Text as a literal inside a regular expression. */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Route guard for the Onshape-key paths (/d/:documentID/wvmT/:wvmType/wvmI/:wvmID/e/:elementID/(b|p)/:id). */
export function checkOnshapeParams(entity: "partID" | "bomID"): RequestHandler<any, any, any> {
    return (req: Request<any, any, any>, res: Response, next: NextFunction) => {
        const p = req.params as Record<string, string>;
        const entityID = p[entity] ?? "";
        if (!isOnshapeKey(p) || !ENTITY_ID.test(entityID)) {
            return res.status(400).json({ message: "Not an Onshape key (24-character hex IDs, wvmType w, v or m)", fields: ["documentID", "wvmType", "wvmID", "elementID", entity] });
        }
        return next();
    };
}
