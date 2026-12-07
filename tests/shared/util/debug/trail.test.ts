import { beforeEach, describe, expect, it } from "vitest";
import {
  browserSummary,
  cleanLabel,
  clearTrail,
  clickStep,
  debugDetails,
  recordApi,
  recordError,
  recordPage,
  recordStep,
  routeShape,
  setDebugVersion,
  trailSteps,
  TRAIL_SIZE,
} from "../../../../shared/util/debug/trail";
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { describeError } from "../../../../shared/util/api/friendlyError";

beforeEach(() => clearTrail());

describe("routeShape", () => {
  it("drops the query and turns ids, numbers, emails and files into :id", () => {
    expect(routeShape("#/bom/2603-1000?tab=parts&who=demo@example.invalid")).toBe("#/bom/:id");
    expect(routeShape("/db/parts/66f1c2a9e4b0a1b2c3d4e5f6/file")).toBe("/db/parts/:id/file");
    expect(routeShape("/drive/1AbCdEfGhIjKlMnOpQrStUvWxYz")).toBe("/drive/:id");
    expect(routeShape("/drive/AbCdEfGhIjKlMnOp")).toBe("/drive/:id");
    expect(routeShape("/users/demo@example.invalid")).toBe("/users/:id");
    expect(routeShape("/files/drawing.pdf")).toBe("/files/:id");
    expect(routeShape("#/workOrders")).toBe("#/workOrders");
    expect(routeShape("/api/auth/shared/name")).toBe("/api/auth/shared/name");
  });
});

describe("the trail", () => {
  it("keeps the last TRAIL_SIZE steps, oldest first", () => {
    for (let i = 0; i < TRAIL_SIZE + 5; i++) recordStep("click", `"Button ${i}"`, i);
    const steps = trailSteps();
    expect(steps).toHaveLength(TRAIL_SIZE);
    expect(steps[0].text).toBe('"Button 5"');
    expect(steps[TRAIL_SIZE - 1].text).toBe(`"Button ${TRAIL_SIZE + 4}"`);
  });

  it("records a page once when it repeats", () => {
    recordPage("#/boms");
    recordPage("#/boms?x=1");
    recordPage("#/bom/9901-1000");
    expect(trailSteps().map((s) => s.text)).toEqual(["#/boms", "#/bom/:id"]);
  });

  it("records a request's method, shape, status, time and ref", () => {
    recordApi("put", "/db/parts/9901-1001?force=1", 500, 212.4, "3f2a9c1e-aaaa-bbbb");
    recordApi("GET", "/db/boms", undefined, 30001);
    expect(trailSteps().map((s) => s.text)).toEqual([
      "PUT /db/parts/:id · 500 · 212 ms · ref 3f2a9c1e",
      "GET /db/boms · no answer · 30001 ms",
    ]);
  });

  it("records an unexpected error's kind and code once, never its message", () => {
    const err = new TypeError("Cannot read demo@example.invalid of undefined");
    describeError(err, "Saving");
    describeError(err, "Saving");
    describeError(new ApiRequestError("secret stuff", 500, { code: "INTERNAL", requestId: "abc" }), "Saving");
    describeError(new ApiRequestError("Not found", 404, { code: "NOT_FOUND" }), "Loading");
    recordError("uncaught RangeError");
    const texts = trailSteps().map((s) => s.text);
    expect(texts).toEqual(["TypeError", "500 INTERNAL", "uncaught RangeError"]);
    expect(texts.join(" ")).not.toMatch(/demo|secret/);
  });
});

describe("cleanLabel and clickStep", () => {
  /** A stand-in for a DOM element (the tests run without a browser). */
  const el = (tag: string, attrs: Record<string, string>, text = "", parentOff = false): Element =>
    ({
      tagName: tag.toUpperCase(),
      textContent: text,
      getAttribute: (k: string) => attrs[k] ?? null,
      closest(sel: string) {
        if (sel === '[data-trail="off"]') return parentOff || attrs["data-trail"] === "off" ? this : null;
        return this;
      },
    }) as unknown as Element;

  it("keeps a label short, on one line, without emails or long numbers", () => {
    expect(cleanLabel("  Save\n  part  ")).toBe("Save part");
    expect(cleanLabel("Send to demo@example.invalid")).toBe("Send to …");
    expect(cleanLabel("Open 9901-1001")).toBe("Open #-#");
    expect(cleanLabel("x".repeat(60))).toHaveLength(40);
  });

  it("names a button by data-trail-label, then aria-label, then its text", () => {
    expect(clickStep(el("button", { "data-trail-label": "Switch person" }, "Hello, Demo user"))).toBe("Switch person");
    expect(clickStep(el("button", { "aria-label": "Close" }, "×"))).toBe('"Close"');
    expect(clickStep(el("button", {}, "Save"))).toBe('"Save"');
    expect(clickStep(el("button", {}, ""))).toBe("(button without a label)");
  });

  it("gives a link's shape, not its text, and skips data-trail=off", () => {
    expect(clickStep(el("a", { href: "#/bom/9901-1000?x=1" }, "Demo assembly"))).toBe("link #/bom/:id");
    expect(clickStep(el("a", { href: "https://drive.google.com/x" }, "Folder"))).toBe("link (another site)");
    expect(clickStep(el("button", {}, "Details", true))).toBeNull();
    expect(clickStep(null)).toBeNull();
  });
});

describe("debugDetails", () => {
  it("lists time, versions, language, page, browser, the error and the steps", () => {
    const at = new Date(2026, 11, 8, 14, 3, 12).getTime();
    setDebugVersion("website", "4.1.1");
    setDebugVersion("server", "6.9.0");
    setDebugVersion("panel", "not a version");
    const text = debugDetails({
      at,
      technical: "500 INTERNAL · Saving a part · ref 3f2a9c1e",
      language: "he",
      page: "#/bom/:id",
      windowSize: "1280×720",
      browser: "Chrome 131 · Windows",
      steps: [
        { at: at - 65_000, kind: "page", text: "#/boms" },
        { at: at - 5_900, kind: "api", text: "PUT /db/parts/:id · 500 · 212 ms · ref 3f2a9c1e" },
      ],
    });
    const lines = text.split("\n");
    expect(lines[0]).toMatch(/^Time: 2026-12-08 14:03:12 \(UTC[+-]\d\d:\d\d\)$/);
    expect(lines.slice(1)).toEqual([
      "Versions: Website 4.1.1 · Server 6.9.0",
      "Language: he",
      "Page: #/bom/:id",
      "Browser: Chrome 131 · Windows · window 1280×720",
      "Error: 500 INTERNAL · Saving a part · ref 3f2a9c1e",
      "",
      "Before it (last 2, oldest first):",
      "  -1 min 5 s  page   #/boms",
      "      -5.9 s  api    PUT /db/parts/:id · 500 · 212 ms · ref 3f2a9c1e",
    ]);
  });

  it("says when nothing was recorded", () => {
    expect(debugDetails({ at: 0, steps: [], page: "", windowSize: "", browser: "Firefox 133 · Linux" })).toMatch(/Versions: unknown[\s\S]*Before it: nothing recorded\.$/);
  });
});

describe("browserSummary", () => {
  it("names the browser and system only", () => {
    expect(browserSummary("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome 131 · Windows");
    expect(browserSummary("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Edge 131 · Windows");
    expect(browserSummary("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).toBe("Safari 17 · iOS");
    expect(browserSummary("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox 133 · Linux");
  });
});
