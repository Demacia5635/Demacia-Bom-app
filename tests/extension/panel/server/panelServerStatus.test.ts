import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Hooks = { onAnswer: () => void; onTrouble: (kind: string, retryAfter?: number) => void; onSlow: () => void };
let hooks: Hooks | null = null;
const probe = vi.fn();

vi.mock("../../../../shared/util/api/ApiService", () => ({ setServerHooks: (h: Hooks) => (hooks = h) }));
vi.mock("../../../../shared/util/api/serverDown", async (original) => ({ ...(await original<object>()), probeServer: () => probe() }));

async function load() {
  vi.resetModules();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { hostname: "demacia5635.github.io" } }));
  const mod = await import("../../../../extension/panel/server/panelServerStatus");
  mod.installPanelServerStatus();
  return mod;
}

describe("the panel's server banner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    probe.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows after 1.5 s of trouble, keeps checking, and goes when GET /api says ready", async () => {
    await load();
    const changes: number[] = [];
    window.addEventListener("bom-panel-server-status-change", () => changes.push(Date.now()));

    probe.mockResolvedValue({ down: "updating" });
    hooks!.onAnswer();
    hooks!.onTrouble("DEPLOYING", 15);
    await vi.advanceTimersByTimeAsync(1000);
    expect(changes).toHaveLength(0); // not for a blip
    await vi.advanceTimersByTimeAsync(600);
    expect(changes).toHaveLength(1); // shown

    // Still updating at the 5 s check; then ready.
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toHaveLength(1);
    probe.mockResolvedValue({ down: null });
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toHaveLength(2); // gone
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("clears the banner at the first check that finds the server ready", async () => {
    await load();
    const changes: number[] = [];
    window.addEventListener("bom-panel-server-status-change", () => changes.push(1));
    probe.mockResolvedValue({ down: null });
    hooks!.onTrouble("NO_ANSWER");
    await vi.advanceTimersByTimeAsync(1600);
    expect(changes).toHaveLength(1); // shown at 1.5 s
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toHaveLength(2); // the check at 5 s found it ready
  });

  it("asks GET /api about a slow request, and shows only when it says so", async () => {
    await load();
    const changes: number[] = [];
    window.addEventListener("bom-panel-server-status-change", () => changes.push(1));
    probe.mockResolvedValue({ down: null });
    hooks!.onSlow();
    await vi.advanceTimersByTimeAsync(2000);
    expect(changes).toHaveLength(0);
    probe.mockResolvedValue("no-answer");
    hooks!.onSlow();
    await vi.advanceTimersByTimeAsync(2000);
    expect(changes).toHaveLength(1);
  });
});
