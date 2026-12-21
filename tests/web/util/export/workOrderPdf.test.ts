import { describe, expect, it } from "vitest";
import { workOrderPdfHtml } from "../../../../web/util/export/workOrderPdf";
import { escapeHtml, FRAME_CSP, frameDocument } from "../../../../web/util/export/printFrame";

const EVIL = [`<img src=x onerror=alert(1)>`, `"><script>alert(1)</script>`, `' onmouseover='x`, `javascript:alert(1)`, `https://evil.example/x.png`];
const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

const html = () =>
  workOrderPdfHtml(
    {
      title: `Work order 1042 ${EVIL[0]}`,
      facts: EVIL.map((v, i) => ({ label: `L${i} ${EVIL[1]}`, value: v })),
      comments: EVIL.join("\n"),
      columns: [{ label: EVIL[0], kind: "code" }, { label: "Name", kind: "name" }, { label: "Bad kind", kind: `x" onclick="y` as never }],
      rows: [
        { imageSrc: "good", cells: [EVIL[1], EVIL[0], EVIL[2]] },
        { imageSrc: "outside", cells: [EVIL[3], EVIL[4], ""] },
        { imageSrc: "svg", cells: ["a", "b", "c"] },
      ],
    },
    new Map([
      ["good", JPEG],
      ["outside", "https://evil.example/x.png"],
      ["svg", "data:image/svg+xml;base64,PHN2Zz4="],
    ]),
  );

describe("work-order PDF (#57, security review)", () => {
  it("shows every value as text: nothing becomes markup", () => {
    const out = html();
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/<img src=x/i);
    expect(out).not.toMatch(/<[^>]*\son\w+\s*=/i); // no event attribute inside any tag
    expect(out).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(out).toContain("&quot;&gt;&lt;script&gt;");
    expect(out).toContain('class="text"'); // an unknown column kind falls back
  });

  it("has no links and no outside addresses; pictures only as our JPEG data: URLs", () => {
    const out = html();
    expect(out).not.toMatch(/<a[\s>]/i);
    expect(out).not.toMatch(/\b(href|action|formaction|srcset)\s*=/i);
    const srcs = [...out.matchAll(/<img\s+src="([^"]*)"/g)].map((m) => m[1]);
    expect(srcs).toEqual([JPEG]); // the outside address and the SVG are left out
    expect(out).not.toContain('src="https:');
  });

  it("puts the CSP first in <head>, before anything else", () => {
    const out = html();
    const head = out.slice(out.indexOf("<head>") + "<head>".length);
    expect(head.startsWith(`<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">`)).toBe(true);
    expect(FRAME_CSP).toContain("default-src 'none'");
    expect(FRAME_CSP).not.toMatch(/script-src|unsafe-eval/);
    expect(out).not.toMatch(/<base|<form/i);
  });

  it("escapes the language and direction too", () => {
    const doc = frameDocument({ dir: `rtl" onload="x` as never, lang: `he"><script>`, title: "t", css: "", body: "" });
    expect(doc).toContain('dir="ltr"');
    expect(doc).not.toContain("<script>");
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
