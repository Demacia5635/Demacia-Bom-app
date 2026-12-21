import type { Response } from "express";

/** An error reply in the API's shape: `{ code, message, fields? }` (API.md "Errors"). */
export const fail = (res: Response, status: number, code: string, message: string, fields?: string[]) =>
    res.status(status).json({ code, message, ...(fields ? { fields } : {}) });
