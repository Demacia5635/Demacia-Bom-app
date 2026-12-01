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

/**
 * "extension 5.0.0" when the browsers have the same version, "extension
 * Chrome 5.0.0 / Firefox 5.1.0" when they differ; "" when nothing is known.
 */
export function extensionVersionLabel(v: ExtensionVersions | null): string {
  if (!v) return "";
  const chrome = v.chrome || v.version;
  const firefox = v.firefox;
  if (chrome && firefox && chrome !== firefox) return `extension Chrome ${chrome} / Firefox ${firefox}`;
  const one = chrome || firefox;
  return one ? `extension ${one}` : "";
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
