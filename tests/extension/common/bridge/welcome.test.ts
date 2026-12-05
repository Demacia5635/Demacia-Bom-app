import { describe, expect, it, vi } from "vitest";

// The panel runs in a frame: window.parent is the shell's page.
const parent = {};
vi.stubGlobal("window", { parent, addEventListener: () => {}, removeEventListener: () => {} });
const { isShellWelcome } = await import("../../../../extension/common/bridge/client");
const { SHELL_ORIGIN, WELCOME } = await import("../../../../extension/common/bridge/protocol");

const port = {} as MessagePort;
const welcome = (fields: Partial<{ origin: string; source: unknown; type: string; ports: MessagePort[] }>) => ({
  origin: fields.origin ?? SHELL_ORIGIN,
  source: (fields.source ?? parent) as MessageEventSource,
  data: { type: fields.type ?? WELCOME },
  ports: fields.ports ?? [port],
});

describe("the hosted panel accepts a welcome only from our extension", () => {
  it("from our shell's origin, the frame's parent, with a port", () => {
    expect(isShellWelcome(welcome({}))).toBe(true);
  });

  it("not from a website that framed the panel and pretends to be a shell", () => {
    expect(isShellWelcome(welcome({ origin: "https://evil.example" }))).toBe(false);
    expect(isShellWelcome(welcome({ origin: "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" }))).toBe(false);
    expect(isShellWelcome(welcome({ source: {} }))).toBe(false);
    expect(isShellWelcome(welcome({ ports: [] }))).toBe(false);
    expect(isShellWelcome(welcome({ type: "something-else" }))).toBe(false);
  });
});
