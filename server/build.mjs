/**
 * `npm run build:server`: compiles the server to plain JavaScript in
 * dist-server/ (git-ignored), so `npm run start:server` starts it with node,
 * without tsx compiling every file at each start (Render's free plan sleeps
 * when idle, so every wake-up is a start).
 *
 * Runs after `npm ci --omit=dev`, so it uses only runtime dependencies
 * (esbuild). Our own code (server/ and the shared/ files it imports) goes into
 * one file; npm packages stay imports, loaded from node_modules at start.
 *
 * - dist-server/server.js sits one level below the repo root, like
 *   server/config.ts did, so config's "../teamemails.csv" is still the root's.
 * - config.ts reads the server's version from "./package.json" next to it:
 *   dist-server/package.json gets server/package.json's version.
 * - .env is read from the working directory (dotenv), as before.
 * - The build fails if the server imports a package that isn't in the root
 *   package.json's dependencies (a dev-only package isn't installed on Render).
 * - dist-server/previewChild.js: the drawing-preview renderer, started as its
 *   own process by the server (services/productionFiles/preview/previewRender.ts).
 */
import { build } from "esbuild";
import { builtinModules } from "node:module";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const out = new URL("dist-server/", root);
const at = (relative) => fileURLToPath(new URL(relative, root));

rmSync(out, { recursive: true, force: true });
mkdirSync(out);

const result = await build({
    entryPoints: {
        server: at("server/server.ts"),
        previewChild: at("server/services/productionFiles/preview/previewChild.ts"),
    },
    outdir: at("dist-server"),
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    target: "node20",
    sourcemap: true,
    metafile: true,
    logLevel: "warning",
});

const { version } = JSON.parse(readFileSync(new URL("server/package.json", root), "utf8"));
writeFileSync(new URL("package.json", out), JSON.stringify({ private: true, type: "module", version }, null, 2) + "\n");

const builtins = new Set(builtinModules);
const packageOf = (path) => path.split("/").slice(0, path.startsWith("@") ? 2 : 1).join("/");
const imported = new Set();
for (const input of Object.values(result.metafile.inputs)) {
    for (const imp of input.imports) {
        if (!imp.external || imp.path.startsWith("node:") || builtins.has(imp.path.split("/")[0])) continue;
        imported.add(packageOf(imp.path));
    }
}
const { dependencies = {} } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const missing = [...imported].filter((name) => !(name in dependencies));
if (missing.length > 0) {
    console.error(`build:server: the server imports ${missing.join(", ")}, not in the root package.json's dependencies (npm ci --omit=dev won't install it).`);
    process.exit(1);
}
const files = Object.keys(result.metafile.inputs).length;
console.log(`build:server: dist-server/server.js + previewChild.js (v${version}) from ${files} files; packages: ${[...imported].sort().join(", ")}`);
