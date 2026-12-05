import { describe, expect, it } from "vitest";
import { bridgeProblemWith, MIN_SHELL_PROTOCOL, PANEL_NEEDS } from "../../../../extension/common/bridge/client";
import { FEATURES, PROTOCOL } from "../../../../extension/common/bridge/protocol";

describe("the hosted panel and the shell's version", () => {
  it("works with this shell (it has every feature the panel needs)", () => {
    expect(bridgeProblemWith({ protocol: PROTOCOL, features: [...FEATURES] })).toBeNull();
    for (const need of PANEL_NEEDS) expect(FEATURES as readonly string[]).toContain(need);
  });

  it('asks for an update when the shell is older or lacks a feature ("Please update the extension")', () => {
    expect(bridgeProblemWith({ protocol: MIN_SHELL_PROTOCOL - 1, features: [...FEATURES] })).toBe("update-needed");
    expect(bridgeProblemWith({ protocol: PROTOCOL, features: FEATURES.filter((f) => f !== "session") })).toBe("update-needed");
    expect(bridgeProblemWith({ protocol: PROTOCOL, features: undefined as unknown as string[] })).toBe("update-needed");
  });

  it("works with a newer shell that has more features", () => {
    expect(bridgeProblemWith({ protocol: PROTOCOL + 1, features: [...FEATURES, "somethingNew"] })).toBeNull();
  });
});
