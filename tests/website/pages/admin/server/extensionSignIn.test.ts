import { describe, expect, it } from "vitest";
import { browserName, extensionSignInView } from "../../../../../src/website/pages/admin/server/extensionSignIn";

const ago = () => "2 hours ago";

describe("extensionSignInView", () => {
  it("isn't shown for an older server without the fields", () => {
    expect(extensionSignInView({}, ago)).toBeNull();
  });

  it("optional mode with writes: the user's wording, names, browsers", () => {
    const v = extensionSignInView(
      {
        extensionSignIn: "optional",
        unsignedWrites: {
          days: 7, total: 6, refused: 0, lastAt: "2026-12-01T10:00:00Z",
          byWho: [
            { who: "Noa", count: 4, lastAt: "2026-12-01T10:00:00Z", source: "Chrome extension" },
            { who: "", count: 2, lastAt: "2026-11-30T10:00:00Z" },
          ],
        },
      },
      ago
    )!;
    expect(v.modeLine).toBe('Old extensions (no sign-in) are still allowed. Switch to "required" once nobody has used one for a week.');
    expect(v.summary).toBe("Writes without sign-in in the last 7 days: 6 (last: 2 hours ago)");
    expect(v.refusedLine).toBeNull();
    expect(v.rows).toEqual([
      { name: "Noa", browser: "Chrome", writes: 4, lastAt: "2026-12-01T10:00:00Z" },
      { name: "(no name)", browser: "—", writes: 2, lastAt: "2026-11-30T10:00:00Z" },
    ]);
  });

  it("required mode at zero: the tick line and refused attempts", () => {
    const v = extensionSignInView({ extensionSignIn: "required", unsignedWrites: { days: 7, total: 0, refused: 3 } }, ago)!;
    expect(v.modeLine).toBe("Sign-in required: old extensions can only read.");
    expect(v.summary).toBe("No writes without sign-in in the last 7 days ✓");
    expect(v.zero).toBe(true);
    expect(v.refusedLine).toBe("Refused attempts: 3");
    expect(v.rows).toEqual([]);
  });

  it("copes with counts the server couldn't read (null)", () => {
    const v = extensionSignInView({ extensionSignIn: "optional", unsignedWrites: null }, ago)!;
    expect(v.summary).toBeNull();
    expect(v.rows).toEqual([]);
  });
});

describe("browserName", () => {
  it("shortens the server's source names", () => {
    expect(browserName("Chrome extension")).toBe("Chrome");
    expect(browserName("no Origin (Firefox)")).toBe("Firefox (no Origin)");
    expect(browserName(undefined)).toBe("—");
  });
});
