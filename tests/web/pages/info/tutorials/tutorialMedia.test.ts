import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mediaFile } from "../../../../../web/pages/info/tutorials/tutorialMedia";
import { SECTIONS } from "../../../../../web/pages/info/tutorials/tutorialsContent";

describe("mediaFile", () => {
  it("Hebrew: the .he file; English: the file itself", () => {
    expect(mediaFile("top-bar.webp", "he")).toBe("top-bar.he.webp");
    expect(mediaFile("bom-views-clip.webm", "he")).toBe("bom-views-clip.he.webm");
    expect(mediaFile("top-bar.webp", "en")).toBe("top-bar.webp");
  });

  it("every tutorial picture and clip is in public/tutorials in both languages", () => {
    const dir = resolve(__dirname, "../../../../../public/tutorials");
    const files = SECTIONS.flatMap((s) => s.topics.flatMap((t) => t.media ?? []).map((m) => m.file));
    const missing = files.flatMap((f) => [f, mediaFile(f, "he")]).filter((f) => !existsSync(resolve(dir, f)));
    expect(missing).toEqual([]);
  });
});
