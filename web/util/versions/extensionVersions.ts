import { useEffect, useState } from "react";

/**
 * The extension's current versions, as the website publishes them in
 * public/extension-version.json (written by `npm run release`):
 * { version, chrome?, firefox? }. `version` is the field older panels read.
 */
export interface ExtensionVersions {
  version?: string;
  chrome?: string;
  firefox?: string;
}

/** Compares "6.0.10" and "6.0.9" part by part, as numbers (> 0: a is newer). */
function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** The newest of the published versions (version, chrome, firefox); undefined when none. */
export function latestExtensionVersion(v: ExtensionVersions | null): string | undefined {
  const all = [v?.version, v?.chrome, v?.firefox].filter((x): x is string => !!x);
  return all.reduce<string | undefined>((best, x) => (best === undefined || compareVersions(x, best) > 0 ? x : best), undefined);
}

/**
 * "extension 6.0.0": always one version, the newest one published for any
 * browser; "" when nothing is known.
 */
export function extensionVersionLabel(v: ExtensionVersions | null): string {
  const latest = latestExtensionVersion(v);
  return latest ? `extension ${latest}` : "";
}

let loading: Promise<ExtensionVersions | null> | null = null;

function loadVersions(): Promise<ExtensionVersions | null> {
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL}extension-version.json`, { cache: "no-cache" })
      .then((res) => (res.ok ? (res.json() as Promise<ExtensionVersions>) : null))
      .catch(() => null);
  }
  return loading;
}

/** The published extension versions (null until loaded, or if the file can't be read). */
export function useExtensionVersions(): ExtensionVersions | null {
  const [versions, setVersions] = useState<ExtensionVersions | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadVersions().then((v) => {
      if (!cancelled) setVersions(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return versions;
}
