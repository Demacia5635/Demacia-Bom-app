/**
 * What a website session may change on a part (issue #42, security review
 * D2): its comments and its price, nothing else. Name, catalog number, part
 * type, files, description, Onshape fields... come from the extension's
 * publish. The website's form only offering those two isn't enough: the
 * server refuses the rest.
 *
 * Who counts as the website: a signed-in session whose client isn't
 * "extension" (members and the admin alike). The extension's publish uses
 * the same route with an extension session, or without one (its old
 * unsigned rights, access.ts), and isn't limited here.
 */

/** The fields a website session may send. */
export const WEBSITE_PART_FIELDS = ["comments", "price"] as const;

/** Longest comments a part may have. */
export const MAX_PART_COMMENTS = 4000;

/** Highest price accepted (any currency): well above any real part, low enough to catch a typo. */
export const MAX_PART_PRICE = 1_000_000;

type Problem = { status: number; code: string; message: string; fields: string[]; max?: number };

/** Whether this save comes from the website (limited to WEBSITE_PART_FIELDS). */
export function isWebsiteSave(user: { client?: string } | undefined): boolean {
    return !!user && user.client !== "extension";
}

/**
 * Why the website may not make this save, or null. `fields` is the cleaned
 * request body (before the server adds the id). On success, `price` sent as
 * text holding a number is turned into that number in `fields`.
 */
export function websitePartProblem(fields: Record<string, unknown>, existing: unknown): Problem | null {
    if (!existing) {
        return { status: 404, code: "PART_NOT_FOUND", message: "The website edits saved parts only: publish it from the extension first", fields: ["id"] };
    }
    const others = Object.keys(fields).filter((key) => !(WEBSITE_PART_FIELDS as readonly string[]).includes(key));
    if (others.length) {
        return {
            status: 400, code: "NOT_EDITABLE_ON_WEBSITE", fields: others,
            message: `The website may change only comments and price (not ${others.join(", ")})`,
        };
    }
    if ("comments" in fields) {
        const comments = fields.comments ?? "";
        if (typeof comments !== "string") return { status: 400, code: "BAD_COMMENTS", message: "comments must be text", fields: ["comments"] };
        if (comments.length > MAX_PART_COMMENTS) {
            return { status: 400, code: "TEXT_TOO_LONG", message: `comments may be up to ${MAX_PART_COMMENTS} characters`, fields: ["comments"], max: MAX_PART_COMMENTS };
        }
        fields.comments = comments;
    }
    if ("price" in fields && fields.price !== null) {
        const raw = fields.price;
        const price = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
        if (!Number.isFinite(price) || price < 0 || price > MAX_PART_PRICE) {
            return { status: 400, code: "BAD_PRICE", message: `price must be a number from 0 to ${MAX_PART_PRICE}`, fields: ["price"], max: MAX_PART_PRICE };
        }
        fields.price = price;
    }
    return null;
}
