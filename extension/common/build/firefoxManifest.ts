/**
 * The Firefox manifest, made from the Chrome one (extension/common/manifest.json,
 * the source of truth; vite.extension.config.ts). Plain functions so tests
 * can check the result without building (firefoxManifest.test.ts).
 *
 * From 6.1.0 F, Firefox shows the same shell as Chrome (shell/panel.html: an
 * iframe of the hosted panel and the bridge), so its panel updates with every
 * website release like Chrome's. Chrome's manifest is untouched (its build
 * stays byte-identical to 6.0.0).
 */
import { firefoxPermissions } from "./firefoxPermissions.ts";

/** Firefox add-on ID (stands in for Chrome's "key": keeps the ID stable across installs). */
export const FIREFOX_ADDON_ID = "demacia-bom@demacia5635";

/**
 * Where installed copies look for a newer signed version: the website's
 * public/firefox/updates.json, next to the signed .xpi files. Added by
 * `npm run release -- firefox-update <signed.xpi>`; deployed with the website.
 */
export const FIREFOX_UPDATE_URL = "https://demacia5635.github.io/Demacia-Bom-app/firefox/updates.json";

/** The shell page, Firefox's sidebar (one per tab: background.firefox.ts). */
export const FIREFOX_PANEL_PATH = "shell/panel.html";

/**
 * The shell's Content Security Policy in Firefox (Sec's, from the 7.0.0
 * review): scripts only from the extension, no plugins, and frames only from
 * the hosted panel's exact URL with its path (never a bare github.io).
 */
export function firefoxCsp(panelUrl: string): string {
  const url = new URL(panelUrl);
  if (!url.pathname.endsWith("/") || url.search || url.hash) throw new Error(`The panel URL must be a folder (…/panel/): ${panelUrl}`);
  return `script-src 'self'; object-src 'none'; frame-src ${url.origin}${url.pathname}`;
}

/**
 * How the Firefox version is shown to people: "6.1.0 F" (the shell's welcome,
 * so the panel's About; extension-version.json's "firefox"). The manifest's
 * version may only hold numbers, so it stays "6.1.0".
 */
export const firefoxShownVersion = (version: string): string => `${version} F`;

/**
 * Turns the Chrome manifest into the Firefox one: its own version
 * (package.json's firefoxVersion), sidebar_action instead of side_panel,
 * background scripts instead of a service worker, a gecko ID instead of
 * "key", and Firefox's CSP.
 */
export function toFirefoxManifest(manifest: Record<string, unknown>, opts: { version: string; panelUrl: string }): Record<string, unknown> {
  const {
    key: _key,
    minimum_chrome_version: _minChrome,
    side_panel: _sidePanel,
    background: _background,
    content_security_policy: _csp,
    permissions,
    ...rest
  } = manifest;
  return {
    ...rest,
    version: opts.version,
    // No sidePanel or clipboardWrite: a permission with a warning would hold back the automatic update (firefoxPermissions.test.ts).
    permissions: firefoxPermissions(permissions as string[]),
    background: { scripts: ["background.js"], type: "module" },
    content_security_policy: { extension_pages: firefoxCsp(opts.panelUrl) },
    sidebar_action: {
      default_title: "Demacia BOM",
      default_panel: FIREFOX_PANEL_PATH,
      open_at_install: false,
    },
    browser_specific_settings: {
      gecko: {
        id: FIREFOX_ADDON_ID,
        update_url: FIREFOX_UPDATE_URL,
        // Firefox 140 brought the built-in data-collection consent the key below uses.
        strict_min_version: "140.0",
        // What the extension sends to the team's server (the user's decision):
        // the Onshape name / email, the BOM read from Onshape, and, only if the
        // user allows it, usage statistics (/tele; telemetryConsent.ts).
        data_collection_permissions: {
          required: ["personallyIdentifyingInfo", "websiteContent"],
          optional: ["technicalAndInteraction"],
        },
      },
      // Firefox for Android has the data-collection key from 142.
      gecko_android: { strict_min_version: "142.0" },
    },
  };
}
