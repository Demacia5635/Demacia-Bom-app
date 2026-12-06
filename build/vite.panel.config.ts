/**
 * The hosted extension panel (A1): the panel UI built as a web page and
 * deployed with the website at
 *   https://demacia5635.github.io/Demacia-Bom-app/panel/
 * The Chrome extension (the "shell") shows it in a full-size iframe and talks
 * to it over a message bridge (extension/common/bridge). Every website deploy
 * updates every panel; the installed shell never changes.
 *
 *   npm run build              -> the website (dist/), then this (dist/panel/)
 *   npm run dev:panel          -> http://localhost:5173/panel/ (the shell's dev build points there)
 *
 * Next to the page:
 * - version.json      { version: <site-version.json>, protocol, build, builtAt } (the shell fetches it to
 *                     tell "website unreachable"; protocol from extension/common/bridge/protocol.json);
 * - shell-config.json from extension/chrome/hosted/public/panel/ (e.g. { "buttonOn": ["assembly"] }).
 * The built page carries a Content-Security-Policy <meta> (A2.5): scripts only
 * from the site, network only to the site and the server.
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** The repo (this file is in build/). */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROTOCOL_FILE = resolve(ROOT, 'extension/common/bridge/protocol.json');
/**
 * The build's root: the hosted panel's page is extension/panel/index.html, so it keeps
 * its path (dist/panel/index.html, the dev server's /panel/) and loads ./app/... in both.
 */
const EXTENSION_DIR = resolve(ROOT, 'extension');
/** Files served next to the page: public/panel/shell-config.json -> /panel/shell-config.json. */
const HOSTED_PUBLIC_DIR = resolve(ROOT, 'extension/chrome/hosted/public');

/** The hosted panel's own version (package.json "panelVersion"), shown and sent in telemetry. */
const panelRelease = (): string => JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).panelVersion ?? '';

/** The website's version (the panel ships with it). */
const siteVersion = (): string => JSON.parse(readFileSync(resolve(ROOT, 'site-version.json'), 'utf8')).version;

/**
 * This build's id, different on EVERY deploy (even with no version bump, even
 * the same commit built again): "<commit12>-<YYYYMMDDHHmmss UTC>". The panel
 * compares the id baked into its bundle (VITE_PANEL_BUILD) with
 * version.json's `build`, and reloads when they differ.
 */
export function panelBuildId(commit: string, builtAt: Date): string {
  const stamp = builtAt.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `${commit.slice(0, 12) || 'local'}-${stamp}`;
}

function currentCommit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA; // the deploy
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

/** Computed once per build, so version.json and the bundle carry the same id (a new deploy = a new id). */
const BUILT_AT = new Date();
const BUILD_ID = panelBuildId(currentCommit(), BUILT_AT);

/** The bridge protocol the panel speaks (Ext's file protocol.json; 1 until it exists). */
const bridgeProtocol = (): number => (existsSync(PROTOCOL_FILE) ? JSON.parse(readFileSync(PROTOCOL_FILE, 'utf8')).protocol : 1);

/**
 * The panel's Content-Security-Policy. A <meta> can't set frame-ancestors
 * (browsers ignore it there): the shell only talks to its own iframe, checked
 * by origin and source.
 */
export function panelCsp(serverOrigin: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    // React style attributes and the built CSS; no inline scripts.
    "style-src 'self' 'unsafe-inline'",
    // The site (version.json, shell-config.json) and the team's server; Onshape goes through the shell.
    `connect-src 'self' ${serverOrigin}`,
    // Onshape images come from the shell as blob:; Drive images through the server;
    // the signed-in person's Google picture.
    `img-src 'self' data: blob: ${serverOrigin} https://*.googleusercontent.com`,
    "font-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

/** What version.json says (the shell fetches it to check the site is reachable; the panel polls it). */
const versionJson = (): string =>
  JSON.stringify({ version: siteVersion(), protocol: bridgeProtocol(), build: BUILD_ID, builtAt: BUILT_AT.toISOString() }, null, 2) + '\n';

/** Build only (the dev server injects inline scripts): the CSP <meta>, and version.json. */
function hostedPanelPlugin(serverOrigin: string): Plugin {
  return {
    name: 'demacia-hosted-panel',
    apply: 'build',
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${panelCsp(serverOrigin)}" />`;
      return html.replace(/<head>/i, `<head>\n    ${meta}`);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'panel/version.json', source: versionJson() });
    },
  };
}

/** The dev server (npm run dev:panel) serves /panel/version.json too, as the shell's dev build fetches it. */
function devVersionJsonPlugin(): Plugin {
  return {
    name: 'demacia-hosted-panel-dev-version',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/panel/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        res.end(versionJson());
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, ROOT, 'VITE_');
  if (command === 'build' && !env.VITE_CLIENT_URL) {
    throw new Error('VITE_CLIENT_URL is not set: add it to .env.local (or the deploy secrets) before building the panel.');
  }
  const serverOrigin = env.VITE_CLIENT_URL ? new URL(env.VITE_CLIENT_URL).origin : 'http://localhost:5050';

  return {
    // extension/ is the root, so panel/index.html keeps its path: dist/panel/index.html, served at .../Demacia-Bom-app/panel/
    // (the dev server: http://localhost:5173/panel/).
    root: EXTENSION_DIR,
    envDir: ROOT,
    base: command === 'build' ? '/Demacia-Bom-app/' : '/',
    // extension/chrome/hosted/public/panel/shell-config.json -> dist/panel/shell-config.json.
    publicDir: HOSTED_PUBLIC_DIR,
    plugins: [react(), tailwindcss(), hostedPanelPlugin(serverOrigin), devVersionJsonPlugin()],
    define: {
      'import.meta.env.VITE_PANEL_HOSTED': JSON.stringify('1'),
      // This build's id (panelBuildId), also in version.json: a different one there means a newer deploy.
      'import.meta.env.VITE_PANEL_BUILD': JSON.stringify(BUILD_ID),
      'import.meta.env.VITE_PANEL_BUILT_AT': JSON.stringify(BUILT_AT.toISOString()),
      // The website version the panel ships with (shown in its title tooltip).
      'import.meta.env.VITE_PANEL_VERSION': JSON.stringify(siteVersion()),
      // The hosted panel's own release (package.json panelVersion, e.g. 6.1.1); the Chrome
      // shell keeps package.json's `version` in its manifest (frozen 6.0.0).
      'import.meta.env.VITE_PANEL_RELEASE': JSON.stringify(panelRelease()),
      __APP_VERSION__: JSON.stringify(siteVersion()),
    },
    server: { port: 5173, strictPort: true },
    build: {
      // Into the website's dist/ (built first), only under panel/: nothing of the website is removed.
      outDir: resolve(ROOT, 'dist'),
      emptyOutDir: false,
      assetsDir: 'panel/assets',
      modulePreload: { polyfill: false },
      rollupOptions: { input: { panel: resolve(EXTENSION_DIR, 'panel/index.html') } },
    },
  };
});
