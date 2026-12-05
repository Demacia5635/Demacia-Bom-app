import { describe, expect, it } from "vitest";

/**
 * The hosted panel shares the website's origin, so it could read the website's
 * own sign-in (web/auth/auth.ts: a token in localStorage, installed into
 * ApiService's auth hooks on import). It must use only the Chrome shell's
 * session (panel/googleAuth.ts). This walks everything hostedMain.tsx
 * imports and checks web/auth/auth.ts is never among it.
 */
const sources = import.meta.glob(["/src/**/*.{ts,tsx}", "/extension/**/*.{ts,tsx}", "/web/**/*.{ts,tsx}", "/shared/**/*.{ts,tsx}"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** "/src/a/b/c.ts" + "../d" → "/src/a/d" (posix paths, as the glob keys). */
function join(fromFile: string, spec: string): string {
  const parts = fromFile.split("/").slice(0, -1);
  for (const piece of spec.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null; // packages
  const base = join(from, spec.split("?")[0]);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (candidate in sources) return candidate;
  }
  return null;
}

function importGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const todo = [entry];
  while (todo.length > 0) {
    const file = todo.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of sources[file].matchAll(/(?:import|export)\s[^"']*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g)) {
      const next = resolveImport(file, m[1] ?? m[2] ?? m[3]);
      if (next) todo.push(next);
    }
  }
  return seen;
}

describe("the hosted panel's code", () => {
  const graph = importGraph("/extension/panel/app/hostedMain.tsx");

  it("never loads the website's own sign-in (its token stays the website's)", () => {
    expect(graph.size).toBeGreaterThan(50); // the walk really followed the panel
    expect(graph.has("/shared/util/api/ApiService.ts")).toBe(true); // ...and into shared/, where a website import could hide
    expect("/web/auth/auth.ts" in sources).toBe(true); // the guarded file is really there (not moved away)
    expect(graph.has("/web/auth/auth.ts")).toBe(false);
  });

  it("uses the shell's session instead", () => {
    expect(graph.has("/extension/panel/signIn/googleAuth.ts")).toBe(true);
  });
});
