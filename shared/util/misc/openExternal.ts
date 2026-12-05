import { bridgeRequest, isHostedPanel } from "../../../extension/common/bridge/client";

/**
 * Stored links (from the database) are only followed when they're safe:
 * - any link: http(s) only, so a stored "javascript:" or "data:" URL never runs;
 * - an Onshape link: https:// on onshape.com or one of its subdomains
 *   (cad.onshape.com, a company's <name>.onshape.com) only.
 * Opened in a new tab with noopener/noreferrer: the page gets no handle back.
 */

/** The link's href when it's http(s), else null. */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/** The link's href when it's https:// on (a subdomain of) onshape.com, else null. */
export function safeOnshapeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || !(host === "onshape.com" || host.endsWith(".onshape.com"))) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function openHref(href: string | null): boolean {
  if (!href) return false;
  // The hosted panel (an iframe in the extension's side panel) asks the shell
  // to open the tab; it only opens our website, Onshape and Google Drive links.
  if (isHostedPanel()) {
    void bridgeRequest("openTab", { url: href }).catch(() => window.open(href, "_blank", "noopener,noreferrer"));
    return true;
  }
  window.open(href, "_blank", "noopener,noreferrer");
  return true;
}

/** Opens an http(s) link in a new tab; false when it was refused. */
export function openExternal(url: string | null | undefined): boolean {
  return openHref(safeExternalUrl(url));
}

/** Opens an Onshape link (https:// on onshape.com) in a new tab; false when it was refused. */
export function openOnshape(url: string | null | undefined): boolean {
  return openHref(safeOnshapeUrl(url));
}
