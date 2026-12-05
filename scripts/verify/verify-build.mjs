/**
 * Proves an extension build is byte-for-byte the same as a saved one: builds
 * it, then compares every file (names and bytes) with the saved folder.
 *
 *   npm run verify:build -- chrome  <saved folder>   e.g. ../../TEST-EXTENSION-6.0.0-shell
 *   npm run verify:build -- firefox <saved folder>
 *   add --no-build to compare the existing dist folder as is
 *
 * Used while moving files around: the Chrome 6.0.0 shell is installed by hand
 * for the last time and must never change (see extension/common/bridge/protocol.ts).
 * Exit code 0 = identical, 1 = different (each difference is listed).
 *
 * The build reads .env.local (the sign-in settings): without it the output
 * differs (sign-in switched off), so this refuses to run.
 */
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TARGETS = {
  chrome: { script: 'build:extension', dist: join(ROOT, 'dist-extension') },
  firefox: { script: 'build:extension:firefox', dist: join(ROOT, 'dist-extension-firefox') },
};

const args = process.argv.slice(2);
const build = !args.includes('--no-build');
const [targetName, savedArg] = args.filter((a) => !a.startsWith('--'));
const target = TARGETS[targetName];
if (!target || !savedArg) {
  console.error(`Usage: npm run verify:build -- <${Object.keys(TARGETS).join('|')}> <saved folder> [--no-build]`);
  process.exit(1);
}
const saved = resolve(process.cwd(), savedArg);
if (!existsSync(saved) || !statSync(saved).isDirectory()) {
  console.error(`No saved build at ${saved}`);
  process.exit(1);
}
if (build && !existsSync(join(ROOT, '.env.local'))) {
  console.error('.env.local is missing: the build would have sign-in switched off. Copy it in first.');
  process.exit(1);
}

if (build) execSync(`npm run ${target.script}`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });

/** Every file under `dir`, as a path relative to it (forward slashes). */
function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split('\\').join('/')];
  });
}

const built = new Set(listFiles(target.dist));
const expected = new Set(listFiles(saved));
const problems = [];
for (const file of expected) if (!built.has(file)) problems.push(`missing from the build: ${file}`);
for (const file of built) if (!expected.has(file)) problems.push(`not in the saved build: ${file}`);
for (const file of built) {
  if (expected.has(file) && !readFileSync(join(target.dist, file)).equals(readFileSync(join(saved, file)))) {
    problems.push(`different bytes: ${file}`);
  }
}

if (problems.length) {
  console.error(`${targetName} build differs from ${saved}:\n  ${problems.sort().join('\n  ')}`);
  process.exit(1);
}
console.log(`${targetName} build is byte-identical to ${saved} (${built.size} files).`);
