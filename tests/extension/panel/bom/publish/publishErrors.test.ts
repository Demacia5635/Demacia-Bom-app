import { afterEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "../../../../../shared/util/api/ApiService";
import { setAdminName } from "../../../../../shared/util/api/friendlyError";
import { describePublishError, explainPublishError } from "../../../../../extension/panel/bom/publish/publishErrors";
import { TECH_LINE } from "../../../../../extension/panel/errors/panelError";
import { setLanguage } from "../../../../../extension/panel/i18n/language";

const withCode = (message: string, status: number, code: string, requestId?: string) => new ApiRequestError(message, status, { code, requestId });
const SCREENSHOT = /^Something went wrong\. Take a screenshot of this and send it to .+\.$/;

afterEach(() => {
  setAdminName(null);
  setLanguage("en");
});

describe("explainPublishError: our server", () => {
  it("says the server couldn't be reached when a request got no answer", () => {
    expect(explainPublishError(new ApiRequestError("Failed to fetch")).cause).toMatch(/could not be reached/);
    expect(explainPublishError({ message: "Network error occurred." }).cause).toMatch(/could not be reached/);
  });

  it("a bug in the panel is unexpected: plain words, and its kind in the technical line, never its message", () => {
    const x = explainPublishError(new TypeError("x is undefined"), "Publish BOM", "2714-3006");
    expect(x.expected).toBe(false);
    expect(x.cause).toMatch(SCREENSHOT);
    expect(x.detail).toBe("TypeError · Publish BOM · 2714-3006");
    expect(x.detail).not.toMatch(/undefined/);
  });

  it("keeps the expected ones: missing records, a concurrent save, the server restarting", () => {
    expect(explainPublishError(new ApiRequestError("no", 404)).next).toMatch(/Refresh BOM/);
    expect(explainPublishError(new ApiRequestError("dup", 409)).cause).toMatch(/same moment/);
    expect(explainPublishError(withCode("down", 503, "DEPLOYING")).cause).toMatch(/starting up or being updated/);
  });

  it("a refused key, a refused value with no fields and a server failure are unexpected, with the request's ref", () => {
    expect(explainPublishError(new ApiRequestError("no", 401)).cause).toMatch(SCREENSHOT);
    expect(explainPublishError(new ApiRequestError("bad", 400)).cause).toMatch(SCREENSHOT);
    const x = explainPublishError(withCode("boom at line 3", 500, "INTERNAL", "3f2a9c1e77"), "Publish BOM", "2714-3006");
    expect(x.cause).toMatch(SCREENSHOT);
    expect(x.detail).toBe("500 INTERNAL · Publish BOM · 2714-3006 · ref 3f2a9c1e");
  });

  it("shows the server's own words for its three refusals, by code or by wording", () => {
    const elsewhere = "X (Arm) was already published from another workspace or version of this Onshape document. Nothing was saved.";
    const taken = 'Catalog number 2714-1000 is already used by another assembly, "Arm". Nothing was saved.';
    const name = '"Gripper" and "Gripper" have the same name. Give them catalog numbers in Onshape, then publish again.';
    for (const err of [withCode(elsewhere, 409, "ASSEMBLY_PUBLISHED_ELSEWHERE"), new ApiRequestError(taken, 409), withCode(name, 409, "ASSEMBLY_NAME_TAKEN")]) {
      const x = explainPublishError(err);
      expect(x).toEqual({ expected: true, cause: err.message, next: "", detail: "" });
    }
  });

  it("says a refusal in the shared words, naming the other item, in the language shown", () => {
    const about = (code: string, message: string, more: Record<string, string>) => new ApiRequestError(message, 409, { code, about: more });
    const taken = about("CATALOG_NUMBER_TAKEN", "Catalog number 2714-1000 is already used. Nothing was saved.", { name: "Arm", catalogNumber: "2714-1000" });
    const elsewhere = about("ASSEMBLY_PUBLISHED_ELSEWHERE", "X was already published elsewhere. Nothing was saved.", { name: "Arm" });
    expect(explainPublishError(taken).cause).toMatch(/The catalog number .*2714-1000.* is also used by the part ".?Arm.?"/u);
    expect(explainPublishError(elsewhere).cause).toMatch(/Arm.*another copy.*Publish it from that copy/);
    for (const err of [taken, elsewhere]) expect(explainPublishError(err).cause).not.toBe(err.message);
    setLanguage("he");
    expect(explainPublishError(taken).cause).toMatch(/[֐-׿]/);
    expect(explainPublishError(elsewhere).cause).toMatch(/[֐-׿]/);
  });

  it("names the admin the server gave", () => {
    setAdminName("Eyal");
    expect(explainPublishError(new ApiRequestError("boom", 500)).cause).toBe("Something went wrong. Take a screenshot of this and send it to Eyal.");
  });
});

describe("explainPublishError: Onshape", () => {
  const onshape = (status: number, code?: string) => ({ source: "onshape", onshapeStatus: status, statusCode: status, message: "m", code });
  it("tells unreachable, no permission, not found and rate limited apart", () => {
    expect(explainPublishError(onshape(0)).cause).toBe("Onshape could not be reached.");
    expect(explainPublishError(onshape(403)).cause).toMatch(/may not have permission/);
    expect(explainPublishError(onshape(404)).next).toMatch(/Refresh BOM/);
    expect(explainPublishError(onshape(429)).cause).toMatch(/limiting/);
    expect(explainPublishError(onshape(0, "RATE_LIMITED")).cause).toMatch(/limiting/);
  });

  it("anything else from Onshape, and a request the allow-list refused, is unexpected", () => {
    const x = explainPublishError(onshape(502), "Publish part", "2714-3006");
    expect(x.cause).toMatch(SCREENSHOT);
    expect(x.detail).toBe("Onshape 502 · Publish part · 2714-3006");
    expect(explainPublishError(onshape(0, "NOT_ALLOWED"), "Publish BOM").detail).toBe("Onshape NOT_ALLOWED · Publish BOM");
  });
});

describe("describePublishError", () => {
  it("an expected one is its cause and next step, with no raw details", () => {
    expect(describePublishError(new ApiRequestError("no", 404))).toBe("Something this BOM uses was deleted or changed since it was loaded. Press Refresh BOM, then publish again.");
    // A refusal with no name: the shared words, which say what to do (not the server's own message).
    expect(describePublishError(withCode("Taken. Nothing was saved.", 409, "CATALOG_NUMBER_TAKEN"))).toMatch(/^This catalog number is also used by .*change one of them/);
  });

  it("an unexpected one ends with its marked technical line", () => {
    const text = describePublishError(withCode("boom", 500, "INTERNAL"), "Publish BOM");
    expect(text.split("\n")).toEqual([expect.stringMatching(SCREENSHOT), `${TECH_LINE}500 INTERNAL · Publish BOM`]);
    expect(text).not.toMatch(/boom/);
  });
});
