import { beforeEach, describe, expect, it, vi } from "vitest";

describe("the 'being updated' screen's rules", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { hostname: "demacia5635.github.io", reload: () => undefined } }));
  });

  it("picks the message from the server's 503 code, or from whether it answered before", async () => {
    const { downKind } = await import("../../../src/website/util/serverStatus");
    expect(downKind("DEPLOYING", true)).toBe("updating");
    expect(downKind("STARTING", true)).toBe("waking");
    expect(downKind("DB_UNAVAILABLE", true)).toBe("database");
    // No answer at all: after it had answered, it's switching versions; since the page opened, it's asleep.
    expect(downKind("NO_ANSWER", true)).toBe("updating");
    expect(downKind("NO_ANSWER", false)).toBe("waking");
  });

  it("reads GET /api's state: ready only when running with its database", async () => {
    const { downFromState } = await import("../../../src/website/util/serverStatus");
    expect(downFromState("ready", "connected")).toBeNull();
    expect(downFromState("stopping", "connected")).toBe("updating");
    expect(downFromState("starting", "disconnected")).toBe("waking");
    expect(downFromState("ready", "disconnected")).toBe("database");
    // An older server without `state`: ready when its database is connected.
    expect(downFromState(undefined, "connected")).toBeNull();
  });
});
