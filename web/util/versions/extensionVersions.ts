import { useEffect, useState } from "react";
import { strings } from "../util.strings";

/**
 * The extension's current versions, as the website publishes them in
 * public/extension-version.json (written by `npm run release`):
 * { version, chrome?, firefox?, panel? }. version / chrome / firefox are the
 * installable shells (`version` is the field older panels read for their
 * update notice); `panel` is the hosted panel's own release (6.1.x), numbered
 * as an extension version.
 */
interface ExtensionVersions {
  version?: string;
  chrome?: string;
  firefox?: string;
  panel?: string;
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

/** The newest of the published versions (version, chrome, firefox, panel); undefined when none. */
export function latestExtensionVersion(v: ExtensionVersions | null): string | undefined {
  const all = [v?.version, v?.chrome, v?.firefox, v?.panel].filter((x): x is string => !!x);
  return all.reduce<string | undefined>((best, x) => (best === undefined || compareVersions(x, best) > 0 ? x : best), undefined);
}

/**
 * "extension 6.1.1": always one version, the newest one published (the hosted
 * panel's once it's ahead of the shells); "" when nothing is known.
 */
export function extensionVersionLabel(v: ExtensionVersions | null): string {
  const latest = latestExtensionVersion(v);
  return latest ? strings.t("extensionLabel", { version: latest }) : "";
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
