/**
 * The extension's release notes (publish/<version>/v<version>.md, and
 * publish/next/vNEXT.md for the version being worked on), bundled into the
 * "What's new in the extension" page when the website is built: publish/
 * itself isn't deployed.
 */

export interface ExtensionNote {
  /** [6, 0, 0] */
  version: number[];
  text: string;
}

export interface ExtensionNotes {
  /** Released versions, newest first. */
  versions: ExtensionNote[];
  /** The next version's notes (vNEXT.md), if any; `planned` from its title ("planned 6.0.0"). */
  next: { planned: string | null; text: string } | null;
}

const compare = (a: number[], b: number[]): number => b[0] - a[0] || b[1] - a[1] || b[2] - a[2];

/**
 * From { path: text } (import.meta.glob of publish/*\/v*.md): the version
 * comes from the file name (v5.0.0.md, whatever the folder is called, e.g.
 * "5.0.0 firefox"); one card per version.
 */
export function parseExtensionNotes(files: Record<string, string>): ExtensionNotes {
  const seen = new Set<string>();
  const versions: ExtensionNote[] = [];
  let next: ExtensionNotes["next"] = null;
  for (const [path, text] of Object.entries(files)) {
    if (/\/vNEXT\.md$/.test(path)) {
      const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
      next = { planned: firstLine.match(/planned (\d+\.\d+\.\d+)/)?.[1] ?? null, text };
      continue;
    }
    const m = path.match(/\/v(\d+)\.(\d+)\.(\d+)\.md$/);
    if (!m) continue;
    const version = m.slice(1).map(Number);
    const key = version.join(".");
    if (seen.has(key)) continue;
    seen.add(key);
    versions.push({ version, text });
  }
  versions.sort((a, b) => compare(a.version, b.version));
  return { versions, next };
}
