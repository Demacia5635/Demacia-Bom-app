/**
 * Who may sign in to the website: the team CSV (columns email,name) plus the
 * one ADMIN_EMAIL. Re-read every 5 minutes, so edits to the file (or Render's
 * Secret File after a redeploy) take effect without code changes.
 * The emails are private: never log them, only how many there are.
 */
import { existsSync, readFileSync } from "node:fs";
import { ADMIN_EMAIL, ALLOWED_EMAILS_FILES } from "../../config";

const RELOAD_MS = 5 * 60 * 1000;

let loadedAt = 0;
let members = new Map<string, string>(); // email (lower case) -> name
let source: string | null = null;

/** A CSV field without surrounding quotes and spaces. */
const cell = (value: string) => value.trim().replace(/^"(.*)"$/, "$1").replace(/""/g, '"').trim();

function load(): void {
    loadedAt = Date.now();
    const file = ALLOWED_EMAILS_FILES.find((path) => existsSync(path));
    if (!file) {
        if (source !== null || members.size) console.warn("[sign-in] no allowed-emails file found: only ADMIN_EMAIL can sign in");
        members = new Map();
        source = null;
        return;
    }
    const next = new Map<string, string>();
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
        if (!line.trim()) continue;
        const comma = line.indexOf(",");
        const email = cell(comma >= 0 ? line.slice(0, comma) : line).toLowerCase();
        const name = comma >= 0 ? cell(line.slice(comma + 1)) : "";
        if (!email.includes("@")) continue; // the header row, or a bad line
        next.set(email, name);
    }
    if (next.size !== members.size || source !== file) console.log(`[sign-in] ${next.size} allowed emails loaded`);
    members = next;
    source = file;
}

function fresh(): Map<string, string> {
    if (Date.now() - loadedAt > RELOAD_MS) {
        try {
            load();
        } catch (err: any) {
            // Keep the last good list; say why without printing the file.
            console.error("[sign-in] couldn't read the allowed-emails file:", err?.code ?? err?.message ?? err);
            loadedAt = Date.now();
        }
    }
    return members;
}

/** The signed-in account's team entry, or null when it may not sign in. */
export function allowedAccount(email: string): { email: string; name: string; role: "member" | "admin" } | null {
    const key = email.trim().toLowerCase();
    const admin = !!ADMIN_EMAIL && key === ADMIN_EMAIL;
    const list = fresh();
    if (!admin && !list.has(key)) return null;
    return { email: key, name: list.get(key) ?? "", role: admin ? "admin" : "member" };
}

/** The team list's rows (email lower case, name as written), for the shared account's name pick. */
export function teamMembers(): { email: string; name: string }[] {
    return [...fresh()].map(([email, name]) => ({ email, name }));
}

/** Whether this email is a row of the team list (not just ADMIN_EMAIL). */
export function onTeamList(email: string): boolean {
    return fresh().has(email.trim().toLowerCase());
}

/** How many emails the list has (for the startup line). Never the emails themselves. */
export function allowedCount(): number {
    return fresh().size;
}
