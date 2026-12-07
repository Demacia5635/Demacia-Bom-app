import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { ADMIN_NAME_FALLBACK, adminName, CheckFailed, describeError, errorSentence, setAdminName, unexpectedMessage } from "../../../../shared/util/api/friendlyError";

// A small in-memory localStorage (the tests run without a browser).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});

const api = (status: number | undefined, message: string, details: { code?: string; requestId?: string; fields?: Record<string, unknown> } = {}) =>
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

describe("describeError: expected problems keep the server's words", () => {
  it.each([
    [401, "Sign in with your team Google account to change parts.", "SIGN_IN_REQUIRED"],
    [403, "This account isn't on the team list.", "NOT_ALLOWED"],
    [404, "Part not found", "NOT_FOUND"],
    [429, "Too many reads. Try again in a minute.", "TOO_MANY_REQUESTS"],
    [400, "Mass comes from Onshape and can't be changed here.", "MEASURED_IN_ONSHAPE"],
    [409, "That catalog number is taken by 9901-0001.", "CATALOG_NUMBER_TAKEN"],
  ])("%i %s", (status, message, code) => {
    expect(describeError(api(status, message, { code, requestId: "abcdef1234" }), "Saving a part")).toEqual({ expected: true, message, detail: "" });
  });

  it("keeps a 400 that names its fields", () => {
    expect(describeError(api(400, "Invalid value for price", { code: "BAD_REQUEST", fields: { price: "x" } })).expected).toBe(true);
  });

  it("says the server is restarting, in plain words", () => {
    for (const code of ["DEPLOYING", "STARTING", "DB_UNAVAILABLE", "NO_ANSWER"]) {
      const d = describeError(api(code === "NO_ANSWER" ? undefined : 503, "Failed to fetch", { code }));
      expect(d.expected).toBe(true);
      expect(d.message).toMatch(/restarting or can't be reached/);
    }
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
