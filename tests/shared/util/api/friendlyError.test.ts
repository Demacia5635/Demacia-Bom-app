import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { ADMIN_NAME_FALLBACK, adminName, CheckFailed, describeError, issuesFolderUrl, setIssuesFolderUrl, errorSentence, setAdminName, unexpectedMessage } from "../../../../shared/util/api/friendlyError";

// A small in-memory localStorage (the tests run without a browser).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});

const api = (status: number | undefined, message: string, details: { code?: string; requestId?: string; fields?: Record<string, unknown>; about?: ApiRequestError["about"] } = {}) =>
  new ApiRequestError(message, status, details);

afterEach(() => setAdminName(null));

describe("adminName", () => {
  it("falls back to the team's admin, and uses the server's name once known", () => {
    expect(adminName()).toBe(ADMIN_NAME_FALLBACK);
    setAdminName("  Dana  ");
    expect(adminName()).toBe("Dana");
    expect(unexpectedMessage()).toBe("Something went wrong. Take a screenshot of this and send it to Dana.");
    setAdminName("");
    expect(adminName()).toBe(ADMIN_NAME_FALLBACK);
  });
});

describe("adminName: only a real name is shown", () => {
  it("accepts letters in any language, spaces and . ' -", () => {
    for (const name of ["Eyal", "Eyal Bar", "אייל", "D'Angelo-Smith Jr.", "Zoë"]) {
      setAdminName(name);
      expect(adminName()).toBe(name);
    }
  });
  it("uses the fallback for anything else", () => {
    for (const name of ["<b>Eyal</b>", "Eyal 2", "a@b.com", "http://x", "Eyal; rm", "-Eyal", "x".repeat(61), "   "]) {
      setAdminName(name);
      expect(adminName()).toBe(ADMIN_NAME_FALLBACK);
    }
  });
  it("reads a kept name from storage only when it's a name", async () => {
    const fresh = async (kept: string) => {
      localStorage.setItem("adminName", kept);
      vi.resetModules();
      return (await import("../../../../shared/util/api/friendlyError")).adminName();
    };
    expect(await fresh("Eyal")).toBe("Eyal");
    expect(await fresh("<img src=x>")).toBe(ADMIN_NAME_FALLBACK);
    localStorage.removeItem("adminName");
  });
});

describe("loadAdminName", () => {
  // A fresh module each time (it asks the server once), with GET /api faked.
  async function load(reply: () => Promise<unknown>) {
    vi.resetModules();
    vi.doMock("../../../../shared/util/api/ApiService", async (orig) => ({ ...(await orig<object>()), fetchFromApi: vi.fn(reply) }));
    const mod = await import("../../../../shared/util/api/friendlyError");
    return { name: await mod.loadAdminName(), mod };
  }
  beforeEach(() => localStorage.setItem("adminName", "Kept"));
  afterEach(() => {
    vi.doUnmock("../../../../shared/util/api/ApiService");
    localStorage.removeItem("adminName");
  });

  it("uses the server's name and keeps it", async () => {
    const { name } = await load(async () => ({ status: "ok", adminName: "Eyal" }));
    expect(name).toBe("Eyal");
    expect(localStorage.getItem("adminName")).toBe("Eyal");
  });
  it("clears the kept name when the server answers without one", async () => {
    const { name } = await load(async () => ({ status: "ok" }));
    expect(name).toBe(ADMIN_NAME_FALLBACK);
    expect(localStorage.getItem("adminName")).toBeNull();
  });
  it("clears it when the server's value isn't a name", async () => {
    expect((await load(async () => ({ adminName: "<script>" }))).name).toBe(ADMIN_NAME_FALLBACK);
    expect(localStorage.getItem("adminName")).toBeNull();
  });
  it("keeps the stored name only when the server can't be reached", async () => {
    const { name } = await load(async () => { throw new Error("offline"); });
    expect(name).toBe("Kept");
    expect(localStorage.getItem("adminName")).toBe("Kept");
  });
});

describe("describeError: the server's expected problems, in our own words", () => {
  it.each([
    [401, "SIGN_IN_REQUIRED", undefined, "You need to be signed in to do this. Sign in with your team Google account, then try again."],
    [401, "NAME_REQUIRED", undefined, "Who's using the team account? Type your first name first, then try again."],
    [403, "NOT_ALLOWED", undefined, "This Google account isn't on the team list. Sign in with your team account, or ask the team's admin to add this one."],
    [403, "ADMIN_ONLY", undefined, "Only the team's admin can do this."],
    [403, "FORBIDDEN", undefined, "You don't have permission to do this. Ask the team's admin if you need it."],
    [404, "NOT_FOUND", undefined, "This wasn't found: it may have been deleted or moved. Reload the page and try again."],
    [413, "TOO_LARGE", undefined, "The file is too big to upload. Use a smaller file."],
    [415, "UNSUPPORTED_TYPE", undefined, "This kind of file can't be uploaded here. For a picture, use a PNG, JPEG, GIF or WebP file."],
    [429, "TOO_MANY_REQUESTS", undefined, "Too many tries in a short time. Wait a few minutes, then try again."],
    [400, "MEASURED_IN_ONSHAPE", undefined, "Mass and size come from Onshape, so they can't be typed in here. Change the part in Onshape, then publish the BOM from the extension."],
    [409, "CONFLICT", undefined, "Someone else changed this at the same moment. Reload the page to see their change, then try again."],
    [409, "PART_IN_USE", undefined, "This part can't be deleted while an assembly still uses it. Remove it from the assembly in Onshape and publish the BOM again first."],
    [409, "CATALOG_NUMBER_TAKEN", { name: "Corner gusset", catalogNumber: "9901-0001" }, 'The catalog number ⁨9901-0001⁩ is also used by the part "⁨Corner gusset⁩". Each part needs its own number: change one of them, then try again.'],
    [409, "CATALOG_NUMBER_TAKEN", { name: "Gearbox", catalogNumber: "9901-2000", kind: "bom" }, 'The catalog number ⁨9901-2000⁩ is also used by the assembly "⁨Gearbox⁩". Give this assembly its own number in Onshape, then publish again.'],
    [409, "CATALOG_NUMBER_TAKEN", { name: "Gearbox" }, 'This catalog number is also used by the assembly "⁨Gearbox⁩". Give this assembly its own number in Onshape, then publish again.'],
    [409, "FILE_IN_USE", { name: "Top plate", kind: "part" }, "This file can't be deleted: \"⁨Top plate⁩\" still uses it."],
    [409, "WORK_ORDER_DELETED", { deletionState: "pending" }, "This work order is waiting for the team's admin to approve its deletion, so it can't be changed right now."],
    [409, "ALREADY_PROCESSED", undefined, "This G-code was already processed."],
    [409, "FILE_CHANGED", undefined, "Someone replaced this file meanwhile, so nothing was saved. Look at the files again."],
    [409, "FILE_NOT_CURRENT", undefined, "Only a G-code in use (Up to date or waiting) can be processed, not an old one."],
    [400, "NOT_GCODE", undefined, "Only a G-code file can be processed."],
  ])("%i %s", (status, code, about, message) => {
    const d = describeError(new ApiRequestError("The server's English, with ids 0123abcd", status, { code, requestId: "abcdef1234", about }), "Saving a part");
    expect(d).toEqual({ expected: true, message, detail: "" });
  });

  it("shows the G-code processor's own words (422 PROCESS_FAILED)", () => {
    const d = describeError(api(422, "Unknown tool T7 on line 12.", { code: "PROCESS_FAILED" }), "Processing a G-code");
    expect(d).toEqual({ expected: true, message: "Unknown tool T7 on line 12.", detail: "" });
  });

  it("cuts a long processor message (it quotes a line of the user's file)", () => {
    const long = `Unknown or missing tool at line: "${"G1X1".repeat(200)}"`;
    const message = describeError(api(422, long, { code: "PROCESS_FAILED" })).message;
    expect(message).toHaveLength(300);
    expect(message.endsWith("…")).toBe(true);
    expect(message.startsWith("Unknown or missing tool at line:")).toBe(true);
  });

  it("the two 400s a person can act on: a text too long, a BOM changed meanwhile", () => {
    expect(describeError(api(400, "comments may be up to 2000 characters", { code: "TEXT_TOO_LONG", about: { max: 2000 } })).message).toBe("This text is too long: it can have at most 2000 characters.");
    expect(describeError(api(400, "Not in the work order's BOM: a_b_c. Reload", { code: "LINES_NOT_IN_BOM" })).message).toBe("The BOM changed since this page was opened. Reload the page, then try again.");
    // English is no longer matched: a BAD_REQUEST with those words is the app's own mistake.
    expect(describeError(api(400, "comments may be up to 2000 characters", { code: "BAD_REQUEST" })).expected).toBe(false);
  });

  it("keeps a 400 that names its fields", () => {
    expect(describeError(api(400, "Invalid value for price", { code: "BAD_REQUEST", fields: { price: "x" } })).expected).toBe(true);
  });

  it("keeps the app's own message for an error it made (no code)", () => {
    expect(describeError(new ApiRequestError("This assembly hasn't been published yet.", 404)).message).toBe("This assembly hasn't been published yet.");
  });

  it("says the server is starting, the data can't be reached, or no answer came, in plain words", () => {
    expect(describeError(api(503, "x", { code: "DEPLOYING" })).message).toMatch(/starting up or being updated/);
    expect(describeError(api(503, "x", { code: "STARTING" })).message).toMatch(/starting up or being updated/);
    expect(describeError(api(503, "x", { code: "DB_UNAVAILABLE" })).message).toMatch(/saved data can't be reached/);
    const d = describeError(api(undefined, "Failed to fetch", { code: "NO_ANSWER" }));
    expect(d.expected).toBe(true);
    expect(d.message).toMatch(/didn't answer|offline/);
  });

  it("asks for a reload when a page's code is gone after a deploy", () => {
    expect(describeError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/Page-1.js")).message).toBe("The website was just updated. Reload the page.");
  });

  it("shows nothing for a cancelled request, and a string as it is", () => {
    expect(describeError(Object.assign(new Error("aborted"), { name: "AbortError" })).message).toBe("");
    expect(describeError("Pick at least one part.")).toEqual({ expected: true, message: "Pick at least one part.", detail: "" });
  });
});

describe("describeError: unexpected problems", () => {
  it("say to send a screenshot, with status, code, action, page and request id, never the raw message", () => {
    setAdminName("Dana");
    const d = describeError(api(500, "TypeError: cannot read x of undefined at /srv/app.js:12", { code: "INTERNAL", requestId: "3f2a9c1e-77aa-4b2c" }), "Saving a part", { page: "#/bom/1" });
    expect(d).toEqual({ expected: false, message: "Something went wrong. Take a screenshot of this and send it to Dana.", detail: "500 INTERNAL · Saving a part · #/bom/1 · ref 3f2a9c1e" });
  });

  it("count a 400 without fields, a reply that isn't JSON and unknown codes as unexpected", () => {
    expect(describeError(api(400, "Bad request", { code: "BAD_REQUEST" })).expected).toBe(false);
    // Made by the app with a 404 status, but not "not found": unexpected, and the endpoint (with its query) isn't shown.
    const html = describeError(api(404, "Server returned HTML instead of JSON. The endpoint '/db/workOrder/all?bomID=abc' might not exist", { code: "NOT_JSON" }), "Loading", { page: "" });
    expect(html).toEqual({ expected: false, message: unexpectedMessage(), detail: "404 NOT_JSON · Loading" });
    expect(describeError(api(502, "Failed to parse API response as JSON.", { code: "NOT_JSON" }), "", { page: "" }).detail).toBe("502 NOT_JSON");
  });

  it("show only the kind of an error in our own code, plus the extras", () => {
    const d = describeError(new TypeError("x is undefined (token=secret)"), "Exporting the PDF", { item: "9901-0001", page: "", version: "6.1.5" });
    expect(d.detail).toBe("TypeError · Exporting the PDF · 9901-0001 · 6.1.5");
    expect(d.detail).not.toContain("secret");
  });

  it("drop the query from the page", () => {
    vi.stubGlobal("location", { hash: "#/bom/1?token=abc", pathname: "/" });
    expect(describeError(new Error("x"), "Loading").detail).toBe("Error · Loading · #/bom/1");
    vi.unstubAllGlobals();
  });
});

describe("errorSentence", () => {
  it("joins a lead with the message", () => {
    expect(errorSentence("Couldn't save", { expected: true, message: "Part not found", detail: "" })).toBe("Couldn't save: Part not found");
    expect(errorSentence("Couldn't save", { expected: false, message: "Something went wrong.", detail: "500" })).toBe("Couldn't save. Something went wrong.");
    expect(errorSentence("Couldn't save", { expected: true, message: "", detail: "" })).toBe("Couldn't save");
  });
});

describe("describeError: the app's own checks (CheckFailed)", () => {
  // The live bug of website 4.1.0: creating a work order whose BOM failed a
  // check said only "Something went wrong (Error · Creating a work order · …)".
  it("shows a failed check's words, so the user can fix the BOM", () => {
    const msg = 'Part "Top plate" (9901-1201) has no material.';
    expect(describeError(new CheckFailed(msg), "Creating a work order", { page: "#/bom/1" })).toEqual({ expected: true, message: msg, detail: "" });
    expect(errorSentence("The work order wasn't created", describeError(new CheckFailed(msg)))).toBe(`The work order wasn't created: ${msg}`);
  });

  it("a plain Error is still a bug: its message stays hidden", () => {
    const d = describeError(new Error("internal detail"), "Creating a work order", { page: "#/bom/1" });
    expect(d.expected).toBe(false);
    expect(d.detail).toBe("Error · Creating a work order · #/bom/1");
    expect(JSON.stringify(d)).not.toContain("internal detail");
  });
});

describe("issuesFolderUrl: the folder for screenshots of problems", () => {
  afterEach(() => setIssuesFolderUrl(null));

  it("keeps an https link, and nothing else", () => {
    expect(issuesFolderUrl()).toBeNull();
    setIssuesFolderUrl("  https://drive.google.com/drive/folders/abc  ");
    expect(issuesFolderUrl()).toBe("https://drive.google.com/drive/folders/abc");
    for (const bad of ["http://example.com/x", "javascript:alert(1)", "not a link", "", `https://x.com/${"a".repeat(600)}`]) {
      setIssuesFolderUrl(bad);
      expect(issuesFolderUrl(), bad).toBeNull();
    }
  });
});
