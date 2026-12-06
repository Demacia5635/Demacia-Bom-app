import { describe, expect, it, vi } from "vitest";

/**
 * Test 2.8 (A1 checklist), automated: an Onshape read the 6.0.0 shell's
 * allow-list doesn't cover must fail VISIBLY in the hosted panel, not
 * silently. Real pieces: the panel's bridge client and onshapeDirect's error
 * mapping, the shell's forwardOnshapeRequest (its allow-list check runs
 * before any fetch), and the panel's error texts. Fake: the shell's page
 * (window.parent) and the port between them.
 */
vi.stubEnv("VITE_PANEL_HOSTED", "1");

const listeners = new Set<(event: unknown) => void>();
const fetchSpy = vi.fn();
vi.stubGlobal("fetch", fetchSpy); // the shell must never reach the network for a refused request
vi.stubGlobal("addEventListener", () => {}); // telemetry.ts listens for the page closing

const { SHELL_ORIGIN, WELCOME, PROTOCOL_1_FEATURES } = await import("../../../../extension/common/bridge/protocol");
const { BridgeError, forwardOnshapeRequest } = await import("../../../../extension/chrome/shell/onshapeRequest");

/** The 6.0.0 shell, as far as the panel can tell: welcome + a port that runs the real allow-list. */
const shellPage = {
  postMessage(message: { type?: string }) {
    if (message?.type !== "demacia-bom:hello") return;
    const channel = new MessageChannel();
    channel.port1.onmessage = async (event: MessageEvent) => {
      const request = event.data as { id: number; type: string; method: "GET" | "POST"; path: string; body?: unknown; accept?: "json" | "binary" };
      try {
        await forwardOnshapeRequest("https://cad.onshape.com", request);
        channel.port1.postMessage({ id: request.id, ok: false, error: { code: "UNEXPECTED", message: "It was let through" } });
      } catch (err) {
        // The same mapping as shellMain.ts's handle().
        const e = err instanceof BridgeError ? err : new BridgeError("NETWORK", String(err));
        channel.port1.postMessage({ id: request.id, ok: false, error: { code: e.code, message: e.message } });
      }
    };
    const welcome = { type: WELCOME, protocol: 1, features: [...PROTOCOL_1_FEATURES], shellVersion: "6.0.0", browser: "chrome", tabId: 1 };
    queueMicrotask(() => listeners.forEach((l) => l({ origin: SHELL_ORIGIN, source: shellPage, data: welcome, ports: [channel.port2] })));
  },
};
vi.stubGlobal("window", {
  parent: shellPage,
  location: { hostname: "demacia5635.github.io", href: "https://demacia5635.github.io/Demacia-Bom-app/panel/" },
  addEventListener: (type: string, l: (event: unknown) => void) => type === "message" && listeners.add(l),
  removeEventListener: (_type: string, l: (event: unknown) => void) => listeners.delete(l),
});

const { onshapeJson } = await import("../../../../extension/panel/onshape/onshapeDirect");
const { describePublishError } = await import("../../../../extension/panel/bom/publish/publishErrors");
const { errorCodeOf } = await import("../../../../extension/panel/telemetry/telemetry");

/** A read outside every allow-listed family (e.g. a future feature's). */
const NEW_READ = "/v9/releasepackages/abc123";

describe("an Onshape read the shell's allow-list doesn't cover (test 2.8)", () => {
  it("fails with the refusal in plain words, and never reaches Onshape", async () => {
    const err = await onshapeJson(NEW_READ).then(
      () => null,
      (e: unknown) => e
    );
    expect(err).toMatchObject({ source: "onshape", onshapeStatus: 0 });
    // Loading the BOM shows this under "Error Loading BOM Data":
    expect((err as { message: string }).message).toBe(
      "The extension refused this Onshape request (NOT_ALLOWED): Not an allowed read: /releasepackages/abc123"
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Publish says it went wrong (not \"can't reach Onshape\"), naming NOT_ALLOWED only in the technical line (6.1.5)", async () => {
    const err = await onshapeJson(NEW_READ).catch((e: unknown) => e);
    const [words, tech] = describePublishError(err, "Publish BOM").split("\n");
    expect(words).toMatch(/^Something went wrong\. Take a screenshot of this and send it to .+\.$/);
    expect(tech).toMatch(/Onshape NOT_ALLOWED · Publish BOM$/);
    // The refused path isn't shown to the user (it's in the console and telemetry).
    expect(tech).not.toMatch(/releasepackages/);
  });

  it("usage statistics record it as EXTENSION_REFUSED", async () => {
    const err = await onshapeJson(NEW_READ).catch((e: unknown) => e);
    expect(errorCodeOf(err)).toBe("EXTENSION_REFUSED");
    expect(errorCodeOf({ source: "onshape", onshapeStatus: 0, message: "Could not reach Onshape" })).toBe("ONSHAPE_UNREACHABLE");
  });
});
