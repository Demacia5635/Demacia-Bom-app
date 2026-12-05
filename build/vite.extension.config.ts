/**
 * Builds for the browser extension (side panel + background worker + in-page button).
 *
 *   npm run build:extension           -> dist-extension/          Chrome (chrome://extensions > Load unpacked)
 *   npm run build:extension:firefox   -> dist-extension-firefox/  Firefox (about:debugging > Load Temporary Add-on)
 *   npm run watch:extension           -> Chrome build, rebuilt on every change
 *
 * Both targets share the panel and content script. They differ in the manifest
 * and the background script: Chrome uses chrome.sidePanel, Firefox uses
 * sidebarAction (see background.firefox.ts). The Firefox config is
 * vite.extension.firefox.config.ts, which calls createExtensionConfig('firefox').
 *
 * Separate from vite.config.ts so the GitHub Pages web app build is untouched.
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { firefoxPermissions } from '../extension/common/build/firefoxPermissions.ts';
import {
  buildTargetProblem,
  DEV_MODE,
  PRODUCTION_BACKEND_ORIGIN,
  PRODUCTION_PANEL_URL,
  PRODUCTION_WEBSITE_URL,
} from '../extension/common/build/buildTargets.ts';

export type ExtensionTarget = 'chrome' | 'firefox';

/** The repo (this file is in build/). */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXT_DIR = resolve(ROOT, 'extension');
/** Each browser's pages live in its own folder, which is the build's root (output paths are relative to it). */
const TARGET_DIR = { chrome: resolve(EXT_DIR, 'chrome'), firefox: resolve(EXT_DIR, 'firefox') };
const MANIFEST_PATH = resolve(EXT_DIR, 'common/manifest.json');

/** The team's website; the Chrome shell shows its /panel/ (A1). */
const WEBSITE_URL = PRODUCTION_WEBSITE_URL;
/** The hosted panel: the website's, or (a "panel-dev" build) the local dev server's. */
const panelUrlFor = (mode: string) => (mode === DEV_MODE ? 'http://localhost:5173/panel/' : PRODUCTION_PANEL_URL);

// Same fallback the web app's SignIn page uses.
const DEFAULT_BACKEND_URL = PRODUCTION_BACKEND_ORIGIN;

/** Firefox add-on ID (stands in for Chrome's "key": keeps the ID stable across installs). */
const FIREFOX_ADDON_ID = 'demacia-bom@demacia5635';

/**
 * Where Firefox looks for new versions (self-distributed add-on): the website's
 * public/firefox/updates.json, next to the signed .xpi files. Added by
 * `npm run release -- firefox-update <signed.xpi>`; deployed with the website.
 */
const FIREFOX_UPDATE_URL = 'https://demacia5635.github.io/Demacia-Bom-app/firefox/updates.json';

/**
 * Turns the Chrome manifest (extension/common/manifest.json, the source of truth) into
 * the Firefox one: sidebar_action instead of side_panel, background scripts
 * instead of a service worker, and a gecko ID instead of "key".
 */
function toFirefoxManifest(manifest: Record<string, unknown>): Record<string, unknown> {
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
    // No sidePanel or clipboardWrite: a permission with a warning would hold back the automatic update (firefoxPermissions.test.ts).
    permissions: firefoxPermissions(permissions as string[]),
    background: { scripts: ['background.js'], type: 'module' },
    sidebar_action: {
      default_title: 'Demacia BOM',
      default_panel: 'panel.html',
      open_at_install: false,
    },
    browser_specific_settings: {
      gecko: {
        id: FIREFOX_ADDON_ID,
        update_url: FIREFOX_UPDATE_URL,
        // Firefox 140 brought the built-in data-collection consent the key below uses.
        strict_min_version: '140.0',
        // What the extension sends to the team's server (the user's decision):
        // the Onshape name / email, the BOM read from Onshape, and, only if the
        // user allows it, usage statistics (/tele; telemetryConsent.ts).
        data_collection_permissions: {
          required: ['personallyIdentifyingInfo', 'websiteContent'],
          optional: ['technicalAndInteraction'],
        },
      },
      // Firefox for Android has the data-collection key from 142.
      gecko_android: { strict_min_version: '142.0' },
    },
  };
}

/**
 * Emits manifest.json with the version from package.json and the backend's
 * origin added to host_permissions (so the side panel can call it without CORS
 * depending on the extension's origin).
 */
function manifestPlugin(backendUrl: string, target: ExtensionTarget, panelUrl: string): Plugin {
  return {
    name: 'demacia-extension-manifest',
    buildStart() {
      this.addWatchFile(MANIFEST_PATH);
    },
    generateBundle() {
      let manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
      const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
      const backendPattern = `${new URL(backendUrl).origin}/*`;

      manifest.version = pkg.version;
      manifest.host_permissions = [...new Set([...manifest.host_permissions, backendPattern])];
      // The shell's page may frame only the hosted panel (A1 design v2, §3).
      manifest.content_security_policy = {
        extension_pages: `script-src 'self'; object-src 'self'; frame-src ${new URL(panelUrl).origin}`,
      };
      if (target === 'firefox') manifest = toFirefoxManifest(manifest);

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

/**
 * The Demacia logo for the in-page BOM button, from the web app's favicon so
 * there's one source. content.ts draws it as an inline <svg> (no extension
 * file the Onshape page could probe for, and nothing for the page's CSP to
 * block), so only the shapes are passed: the favicon is one path in one group.
 */
function readLogo(): { viewBox: string; transform: string; d: string } {
  const svg = readFileSync(resolve(ROOT, 'public/favicon.svg'), 'utf8');
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1];
  const transform = svg.match(/<g[^>]*\stransform="([^"]+)"/)?.[1] ?? '';
  const paths = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  if (!viewBox || paths.length === 0) throw new Error('public/favicon.svg: no viewBox or path for the extension logo');
  return { viewBox, transform, d: paths.join(' ') };
}

export function createExtensionConfig(target: ExtensionTarget) {
  return defineConfig(({ mode }) => {
    const env = loadEnv(mode, ROOT, 'VITE_');
    const backendUrl = env.VITE_CLIENT_URL || DEFAULT_BACKEND_URL;
    const panelUrl = panelUrlFor(mode);
    // Sec's L11: a build bakes the server and panel in for good, so only production (or panel-dev).
    const problem = buildTargetProblem(mode, backendUrl, panelUrl);
    if (problem) throw new Error(`Extension build refused: ${problem}`);

    return {
      root: TARGET_DIR[target],
      base: '/',
      envDir: ROOT,
      publicDir: resolve(EXT_DIR, 'common/public'),
      define: {
        __DEMACIA_LOGO__: JSON.stringify(readLogo()),
        __PANEL_URL__: JSON.stringify(panelUrl),
        __WEBSITE_URL__: JSON.stringify(WEBSITE_URL),
      },
      plugins: [react(), tailwindcss(), manifestPlugin(backendUrl, target, panelUrl)],
      build: {
        outDir: resolve(ROOT, target === 'firefox' ? 'dist-extension-firefox' : 'dist-extension'),
        emptyOutDir: true,
        // Extension pages forbid inline scripts; keep the output free of them.
        modulePreload: { polyfill: false },
        rollupOptions: {
          input: {
            // Chrome: the shell (an iframe of the hosted panel + the bridge). Firefox: the bundled panel.
            ...(target === 'firefox'
              ? { panel: resolve(TARGET_DIR.firefox, 'panel.html') }
              : { shell: resolve(TARGET_DIR.chrome, 'shell/panel.html') }),
            background: resolve(
              ROOT,
              target === 'firefox' ? 'extension/firefox/background.firefox.ts' : 'extension/chrome/background.ts'
            ),
            // Content scripts run as classic scripts: content.ts must not import anything.
            content: resolve(ROOT, 'extension/common/content.ts'),
          },
          output: {
            // manifest.json references background.js / content.js by fixed name.
            entryFileNames: (chunk) =>
              chunk.name === 'panel' || chunk.name === 'shell' ? 'assets/[name]-[hash].js' : '[name].js',
          },
        },
      },
    };
  });
}

export default createExtensionConfig('chrome');
