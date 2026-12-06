import { afterEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { setAdminName } from "../../../../shared/util/api/friendlyError";
import { describePanelError, errorLine, TECH_LINE } from "../../../../extension/panel/errors/panelError";

afterEach(() => setAdminName(null));

describe("the panel's errors in plain words (6.1.5)", () => {
  it("Onshape offline, busy, no access and not found say what to do; anything else is unexpected", () => {
    const onshape = (onshapeStatus: number, code?: string) => ({ source: "onshape", onshapeStatus, code, message: "raw" });
    for (const err of [onshape(0), onshape(429), onshape(0, "RATE_LIMITED"), onshape(403), onshape(404)]) {
      expect(describePanelError(err, "Reading the Part Studio")).toMatchObject({ expected: true, detail: "" });
    }
    expect(describePanelError(onshape(500), "Reading the Part Studio", "2714-3006")).toMatchObject({
      expected: false,
      detail: "Onshape 500 · Reading the Part Studio · 2714-3006",
    });
  });

  it("our server refusing the panel's key is unexpected (nothing the user can fix), with its ref", () => {
    const d = describePanelError(new ApiRequestError("Missing client secret", 401, { code: "NO_SECRET", requestId: "abcdef1234" }), "Suppress", "2714-3006");
    expect(d.expected).toBe(false);
    expect(d.detail).toBe("401 NO_SECRET · Suppress · 2714-3006 · ref abcdef12");
    expect(d.message).not.toMatch(/secret/i);
  });

  it("errorLine: the lead, the words, and the marked technical line; the admin by name", () => {
    setAdminName("Eyal");
    const text = errorLine("Couldn't suppress \"Plate\"", describePanelError(new ApiRequestError("boom", 500, { code: "INTERNAL" }), "Suppress"));
    expect(text).toBe(`Couldn't suppress "Plate". Something went wrong. Take a screenshot of this and send it to Eyal.\n${TECH_LINE}500 INTERNAL · Suppress`);
    expect(errorLine("Couldn't read this Part Studio", describePanelError({ source: "onshape", onshapeStatus: 0 }, "x"))).toMatch(/^Couldn't read this Part Studio: Onshape could not be reached/);
  });
});
