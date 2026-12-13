/**
 * Answers about mirrored copies of bought parts and kits (panel 6.2), shared
 * team-wide per top assembly:
 * GET /db/mirror-answers?documentID=&elementID=&config= -> { answers },
 * POST /db/mirror-answers { documentID, elementID, config, kind, mirrored, original, same, by? } -> { ok: true }.
 * Members only; same null removes an answer.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
const D = "0123456789abcdef01234567", E = "fedcba9876543210fedcba98", OTHER = "89abcdef0123456789abcdef";
const TAG = "_c1a2b3c4d";
const partKey = (p: string) => `${D}/${OTHER}/${p}`;
let server: Server;
let api = "";
let memberToken = "";
/** The mirrorAnswers collection, by _id. */
let docs = new Map<string, Rec>();

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const MirrorAnswer = (await import("../../../../server/models/MirrorAnswer")).default as any;
    MirrorAnswer.find = (filter: Rec, projection: Rec) => {
        expect(Object.keys(filter).sort()).toEqual(["config", "documentID", "elementID"]);
        expect(projection).toEqual({ _id: 0, kind: 1, mirrored: 1, original: 1, same: 1, by: 1, at: 1 });
        const found = [...docs.values()].filter((d) => d.documentID === filter.documentID && d.elementID === filter.elementID && d.config === filter.config);
        return { lean: async () => found.map(({ kind, mirrored, original, same, by, at }) => ({ kind, mirrored, original, same, by, at })) };
    };
    MirrorAnswer.updateOne = async (filter: Rec, update: Rec, options: Rec) => {
        expect(options).toEqual({ upsert: true });
        docs.set(filter._id, { _id: filter._id, ...docs.get(filter._id), ...update.$set });
        return {};
    };
    MirrorAnswer.deleteOne = async (filter: Rec) => {
        docs.delete(filter._id);
        return {};
    };
    for (const path of ["../../../../server/models/AuditEntry", "../../../../server/models/Event"]) ((await import(path)).default as any).create = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    docs = new Map();
});

const auth = (signedIn: boolean) => ({ "x-client-secret": "test-client-secret", ...(signedIn ? { Authorization: `Bearer ${memberToken}` } : {}) });
const list = (query: Rec, signedIn = true) =>
    fetch(`${api}/db/mirror-answers?${new URLSearchParams(query)}`, { headers: auth(signedIn) });
const set = (body: unknown, signedIn = true) => fetch(`${api}/db/mirror-answers`, {
    method: "POST",
    headers: { ...auth(signedIn), "Content-Type": "application/json" },
    body: JSON.stringify(body),
});
const assembly = { documentID: D, elementID: E, config: "" };
const partAnswer = { ...assembly, kind: "part", mirrored: partKey("JHD"), original: partKey("JFC") };
const kitAnswer = { ...assembly, kind: "kit", mirrored: [partKey("JKA"), partKey(`JKB${TAG}`)].join(","), original: partKey("KIT") };

describe("mirror answers", () => {
    it("save, list, replace, remove", async () => {
        expect(await (await list(assembly)).json()).toEqual({ answers: [] });
        const r = await set({ ...partAnswer, same: true, by: "Noa Levi" });
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({ ok: true });
        expect((await set({ ...kitAnswer, same: false, by: "Dan" })).status).toBe(200);
        // Another assembly, or another configuration of it: kept apart.
        await set({ ...partAnswer, elementID: OTHER, same: true });
        await set({ ...partAnswer, config: TAG, same: false });

        const { answers } = await (await list(assembly)).json();
        expect(answers).toEqual([
            { kind: "kit", mirrored: kitAnswer.mirrored, original: kitAnswer.original, same: false, by: "Dan", at: expect.any(String) },
            { kind: "part", mirrored: partAnswer.mirrored, original: partAnswer.original, same: true, by: "Noa Levi", at: expect.any(String) },
        ]);
        expect(new Date(answers[0].at).toISOString()).toBe(answers[0].at);
        expect((await (await list({ ...assembly, config: TAG })).json()).answers).toEqual([expect.objectContaining({ kind: "part", same: false })]);

        // Answering again replaces it.
        await set({ ...partAnswer, same: false, by: "Dan" });
        expect(docs.size).toBe(4);
        expect((await (await list(assembly)).json()).answers[1]).toMatchObject({ kind: "part", same: false, by: "Dan" });

        // null removes it (also when it isn't there).
        expect((await set({ ...partAnswer, same: null })).status).toBe(200);
        expect((await set({ ...partAnswer, same: null })).status).toBe(200);
        expect((await (await list(assembly)).json()).answers).toEqual([expect.objectContaining({ kind: "kit" })]);
    });
    it("without by: the signed-in name; stored with the assembly and a date", async () => {
        await set({ ...partAnswer, same: true });
        const [doc] = [...docs.values()];
        expect(doc).toMatchObject({ ...partAnswer, same: true, by: "Member" });
        expect(doc.at).toBeInstanceOf(Date);
        expect(doc._id).toMatch(/^[0-9a-f]{64}$/);
    });
    it("bad input: 400 with the fields, nothing saved", async () => {
        const good = { ...partAnswer, same: true };
        for (const [bad, field] of [
            [{ documentID: "abc" }, "documentID"],
            [{ elementID: E.toUpperCase() }, "elementID"],
            [{ documentID: { $ne: "" } }, "documentID"],
            [{ config: undefined }, "config"],
            [{ config: "_c1A2B3C4D" }, "config"],
            [{ config: "_c123" }, "config"],
            [{ kind: "assembly" }, "kind"],
            [{ mirrored: "" }, "mirrored"],
            [{ mirrored: "a b" }, "mirrored"],
            [{ original: "x".repeat(2001) }, "original"],
            [{ original: 7 }, "original"],
            [{ same: "yes" }, "same"],
            [{ same: undefined }, "same"],
            [{ by: 5 }, "by"],
        ] as const) {
            const r = await set({ ...good, ...bad });
            expect(r.status).toBe(400);
            expect((await r.json()).fields).toContain(field);
        }
        expect(docs.size).toBe(0);
        expect((await set({ ...good, original: "x".repeat(2000), mirrored: "aZ09_/,:.-" })).status).toBe(200);
        for (const query of [{ ...assembly, documentID: "abc" }, { ...assembly, elementID: "" }, { ...assembly, config: "_cXYZ" }, { documentID: D }]) {
            expect((await list(query)).status).toBe(400);
        }
        expect((await fetch(`${api}/db/mirror-answers?documentID=${D}&documentID=${D}&elementID=${E}&config=`, { headers: auth(true) })).status).toBe(400);
    });
    it("members only: 401 without a session", async () => {
        expect((await list(assembly, false)).status).toBe(401);
        expect((await set({ ...partAnswer, same: true }, false)).status).toBe(401);
        expect(docs.size).toBe(0);
    });
});
