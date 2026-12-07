import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ErrorLines from "../../../../extension/panel/errors/ErrorLines";
import { TECH_LINE } from "../../../../extension/panel/errors/panelError";
import { unexpectedMessage } from "../../../../shared/util/api/friendlyError";
import { clearTrail, trailSteps } from "../../../../shared/util/debug/trail";
import { currentToasts, dismissToast, pinToast, showToast } from "../../../../extension/panel/toasts/toastStore";

afterEach(() => {
  vi.useRealTimers();
  clearTrail();
});

describe("the panel and the error Details (Web's debug trail, 2026-12-08)", () => {
  it("an unexpected error in the panel gets the Details toggle", () => {
    const html = renderToStaticMarkup(createElement(ErrorLines, { text: `Publish BOM. ${unexpectedMessage()}\n${TECH_LINE}500 INTERNAL · Publish BOM` }));
    expect(html).toMatch(/Details/);
    expect(renderToStaticMarkup(createElement(ErrorLines, { text: "Add a material." }))).not.toMatch(/Details/);
  });

  it("a toast whose Details were opened stays up until it's closed", () => {
    vi.useFakeTimers();
    showToast("a");
    showToast("b");
    const [a, b] = currentToasts();
    pinToast(a.id);
    vi.advanceTimersByTime(10_000);
    expect(currentToasts().map((t) => [t.message, !!t.pinned])).toEqual([["a", true]]);
    dismissToast(a.id);
    expect(currentToasts()).toEqual([]);
    expect(b.id).not.toBe(a.id);
  });

  it("Onshape calls are kept as shapes only: no ids, no configuration", async () => {
    vi.resetModules();
    vi.doMock("../../../../extension/common/bridge/client", () => ({ isHostedPanel: () => false, BridgeRequestError: class extends Error {} }));
    vi.doMock("../../../../extension/panel/telemetry/telemetry", () => ({ recordOnshapeCall: () => {} }));
    const trail = await import("../../../../shared/util/debug/trail");
    const direct = await import("../../../../extension/panel/onshape/onshapeDirect");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ bomTable: { items: [] } }), { status: 200 })));
    const D = "a1b2c3d4e5f6a1b2c3d4e5f6";
    await direct.getBom({ documentID: D, wvmType: "w", wvmID: D, elementID: D }, true, "Ratio=3:1").catch(() => {});
    vi.unstubAllGlobals();
    const api = trail.trailSteps().filter((s) => s.kind === "api").map((s) => s.text);
    expect(api.length).toBe(1);
    expect(api[0]).toMatch(/^GET onshape\/assemblies\/d\/:id\/w\/:id\/e\/:id\/bom · 200 · \d+ ms$/);
    expect(api[0]).not.toContain(D);
    expect(api[0]).not.toContain("Ratio");
    expect(trailSteps).toBeDefined();
  });
});
