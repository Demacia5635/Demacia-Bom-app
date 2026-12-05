import { describe, expect, it } from "vitest";
import manifest from "../../../../extension/common/manifest.json";
import { FIREFOX_5_1_0_PERMISSIONS, FIREFOX_WARNING_PERMISSIONS, firefoxPermissions } from "../../../../extension/common/build/firefoxPermissions";

describe("Firefox updates from 5.1.0 without asking", () => {
  const firefox = firefoxPermissions(manifest.permissions);
  const added = firefox.filter((p) => !FIREFOX_5_1_0_PERMISSIONS.includes(p));

  it("adds only permissions without a Firefox warning", () => {
    expect(added.filter((p) => FIREFOX_WARNING_PERMISSIONS.includes(p))).toEqual([]);
  });

  it("is exactly 5.1.0's plus identity, storage, alarms (a new one must be checked against Firefox's warning list)", () => {
    expect(added.sort()).toEqual(["alarms", "identity", "storage"]);
  });

  it("keeps every 5.1.0 permission", () => {
    for (const p of FIREFOX_5_1_0_PERMISSIONS) expect(firefox).toContain(p);
  });

  it("Chrome keeps clipboardWrite (the shell's copy request); Firefox doesn't get it", () => {
    expect(manifest.permissions).toContain("clipboardWrite");
    expect(firefox).not.toContain("clipboardWrite");
    expect(firefox).not.toContain("sidePanel");
  });
});
