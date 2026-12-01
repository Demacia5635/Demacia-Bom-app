# Website: next version

**Unreleased.** On branch `fix/web`, not on `MASTER` yet.

## New

- **Versions in the top bar.** Next to "Bom App": "v3.1.1 · extension Chrome 5.0.0 / Firefox 5.1.0" (or "extension 6.0.0" when both browsers match), small and grey, linking to What's new. On phones only the website version shows; What's new now starts with both. The extension versions are read from `extension-version.json` when the page loads, so a release that only changes that file updates the label without a website rebuild. (`cc8d071`)
- **Work-order list: bought parts in the summary line.** "2 in manufacturing · 24 finished manufacturing · 1 to buy · 19 bought". Untracked parts and zero counts aren't listed. (`ff94caf`)
- **`#/server`: "Extension sign-in" section** (admin). Says whether old extensions without sign-in are still allowed, how many writes came without sign-in in the last 7 days ("No writes without sign-in in the last 7 days ✓" at zero), and a table "Who still uses an old extension" (Name, Browser, Writes, Last); in required mode also "Refused attempts". Hidden on servers older than the sign-in round. (`62ebf0c`)
- **The extension's panel is now also a page of the website** (`/panel/`, for Chrome 6.0.0's shell). `npm run build` builds it next to the website (no deploy change); `npm run dev:panel` serves it locally. It has its own strict content security policy (scripts only from the site, connections only to the site and the server, no frames, no forms) and publishes `panel/version.json` (version + bridge protocol) and `panel/shell-config.json` (which tab types show the extension button: assemblies). Opened outside the extension it only shows "The extension didn't answer. [Retry]". (`3bad2bb`)
- **Every website deploy is a new panel version.** `panel/version.json` gains `build` (the commit plus the build time) and `builtAt`; the same id is built into the panel, so the extension can tell any deploy apart, even one without a version bump. (`48e9ca8`)

## Changes

- `extension-version.json` lists each browser's version next to the old `version` field (which stays: Chrome 5.0.0 and Firefox 5.1.0 read it for their "Update available" tag): `{ "version": "5.0.0", "chrome": "5.0.0", "firefox": "5.1.0" }`. (`62c5822`)
- Release script: `firefox-update` sets only the Firefox version (it used to raise `version` too, which would have shown Chrome users a false "Update available"); `extension-announce` sets the Chrome version and `version`; `--dry-run` now really changes nothing. (`62c5822`)

## Fixes

- Record IDs are URL-encoded in the BOM list's and the work-order page's requests. (`a5b2014`)
