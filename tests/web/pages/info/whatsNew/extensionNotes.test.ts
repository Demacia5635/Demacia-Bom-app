import { describe, expect, it } from "vitest";
import { parseExtensionNotes } from "../../../../../web/pages/info/whatsNew/extensionNotes";

describe("parseExtensionNotes", () => {
  it("sorts released versions newest first, by the file name's version", () => {
    const notes = parseExtensionNotes({
      "../../../publish/4.0.0/v4.0.0.md": "# Extension v4.0.0",
      "../../../publish/10.0.0/v10.0.0.md": "# Extension v10.0.0",
      "../../../publish/5.0.0 firefox/v5.0.0.md": "# Extension v5.0.0",
      "../../../publish/5.1.0/v5.1.0.md": "# Extension v5.1.0",
    });
    expect(notes.versions.map((v) => v.version.join("."))).toEqual(["10.0.0", "5.1.0", "5.0.0", "4.0.0"]);
    expect(notes.next).toBeNull();
  });

  it("keeps vNEXT.md apart, with the planned version from its title", () => {
    const notes = parseExtensionNotes({
      "../../../publish/next/vNEXT.md": "# Extension: next version (planned 6.0.0, Chrome and Firefox)\n\nNot built yet.",
      "../../../publish/5.1.0/v5.1.0.md": "# Extension v5.1.0",
    });
    expect(notes.next?.planned).toBe("6.0.0");
    expect(notes.versions).toHaveLength(1);
  });

  it("has no planned version when the title doesn't say one", () => {
    expect(parseExtensionNotes({ "x/publish/next/vNEXT.md": "# Extension: next version\n" }).next?.planned).toBeNull();
  });

  it("shows a version once even when two folders have its notes", () => {
    const notes = parseExtensionNotes({ "a/publish/6.0.0/v6.0.0.md": "one", "a/publish/6.0.0 chrome/v6.0.0.md": "two" });
    expect(notes.versions).toHaveLength(1);
  });

  it("ignores files that aren't version notes", () => {
    expect(parseExtensionNotes({ "a/publish/README.md": "x", "a/publish/1.0/v1.0.md": "y" }).versions).toEqual([]);
  });
});
