/**
 * The panel's URL for a build: ?build=<the deployed build> (from
 * version.json), so GitHub Pages' cache (10 minutes) can't serve an old
 * index.html; a timestamp when the build isn't known.
 */
export function panelUrlFor(panelUrl: string, tab: number | null, build: unknown): string {
  const url = new URL(panelUrl);
  if (tab !== null) url.searchParams.set("tab", String(tab));
  url.searchParams.set("build", typeof build === "string" && build !== "" ? build : `t${Date.now()}`);
  return url.href;
}
