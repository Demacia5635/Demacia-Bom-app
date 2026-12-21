import { describe, expect, it } from "vitest";
import { FEATURES, PROTOCOL, PROTOCOL_1_FEATURES, type BridgePush, type BridgeRequest } from "../../../../extension/common/bridge/protocol";
import { MIN_SHELL_PROTOCOL, PANEL_NEEDS, bridgeProblemWith } from "../../../../extension/common/bridge/client";

/**
 * 6.0.0 is the last manual install: its shell (protocol 1) is the one users
 * keep. The hosted panel must stay compatible with it forever (the rule in
 * protocol.ts). If one of these fails, a website deploy would show every
 * user "Please update the extension" with nothing to update to.
 */
const sources = import.meta.glob("/extension/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("the hosted panel and the 6.0.0 shell (protocol 1), forever", () => {
  it("never requires a newer shell", () => {
    expect(MIN_SHELL_PROTOCOL).toBe(1);
    for (const need of PANEL_NEEDS) expect(PROTOCOL_1_FEATURES).toContain(need);
  });

  it("works with the 6.0.0 shell's exact welcome", () => {
    expect(bridgeProblemWith({ protocol: 1, features: [...PROTOCOL_1_FEATURES] })).toBeNull();
  });

  it("only asks the shell for what protocol 1 has (newer requests must be optional, behind a feature check)", () => {
    const used = new Set<string>();
    for (const [file, text] of Object.entries(sources)) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      for (const m of text.matchAll(/bridge(?:Request(?:<[^>]*>)?|OnshapeFetch)\(\s*"([^"]+)"/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(3); // the scan really found the calls
    for (const type of used) expect(PROTOCOL_1_FEATURES, `bridge request "${type}"`).toContain(type.split(".")[0]);
  });

  it("the typed protocol-1 messages are exactly its features", () => {
    // Every request and push type, once (the compiler checks the lists are complete).
    const requests: Record<BridgeRequest["type"], true> = {
      onshape: true, image: true, notify: true, openTab: true, copy: true,
      "session.get": true, "session.signIn": true, "session.signOut": true, "session.refresh": true, "shellOptions.get": true,
    };
    const pushes: Record<BridgePush["type"], true> = { location: true, session: true };
    const features = new Set([...Object.keys(requests), ...Object.keys(pushes)].map((type) => type.split(".")[0]));
    expect([...features].sort()).toEqual([...PROTOCOL_1_FEATURES].sort());
  });

  it("this shell still speaks protocol 1 with every protocol-1 feature", () => {
    expect(PROTOCOL).toBeGreaterThanOrEqual(1);
    for (const f of PROTOCOL_1_FEATURES) expect(FEATURES as readonly string[]).toContain(f);
  });
});
