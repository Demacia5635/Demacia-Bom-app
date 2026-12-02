/**
 * The Firefox manifest's permissions (vite.extension.config.ts's
 * toFirefoxManifest uses this). Firefox holds back an automatic update that
 * adds a permission with an install warning until the user accepts it, so
 * 5.1.0 → 6.0.0 (and every later update) must add only warning-free ones:
 * firefoxPermissions.test.ts checks it.
 */

/** Chrome-only: the side panel API, and the Chrome shell's "copy" bridge request (Firefox's bundled panel copies on a click, which needs no permission). */
export const CHROME_ONLY_PERMISSIONS = ["sidePanel", "clipboardWrite"];

export function firefoxPermissions(chromePermissions: readonly string[]): string[] {
  return chromePermissions.filter((p) => !CHROME_ONLY_PERMISSIONS.includes(p));
}

/** What the signed Firefox 5.1.0 shipped with (publish/5.1.0's manifest.json). */
export const FIREFOX_5_1_0_PERMISSIONS = ["cookies", "notifications"];

/**
 * API permissions that show a warning in Firefox (and so block a silent
 * update when newly added): the webext-perms-description-* strings in
 * mozilla-central toolkit/locales/en-US/toolkit/global/extensionPermissions.ftl
 * (checked 2026-12-02 for clipboardWrite, clipboardRead, notifications, tabs,
 * history, browsingData). identity, storage, alarms and cookies have none.
 */
export const FIREFOX_WARNING_PERMISSIONS = [
  "bookmarks",
  "browserSettings",
  "browsingData",
  "clipboardRead",
  "clipboardWrite",
  "declarativeNetRequest",
  "declarativeNetRequestFeedback",
  "devtools",
  "downloads",
  "downloads.open",
  "find",
  "geolocation",
  "history",
  "management",
  "nativeMessaging",
  "notifications",
  "pkcs11",
  "privacy",
  "proxy",
  "sessions",
  "tabHide",
  "tabs",
  "topSites",
  "trialML",
  "userScripts",
  "webNavigation",
];
