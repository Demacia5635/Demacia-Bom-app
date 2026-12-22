/**
 * Renders a drawing PDF's first page to a PNG in a child process
 * (previewChild.ts), never on the request thread (security review). The PDF
 * goes over IPC; the PNG comes back the same way and is checked here.
 *
 * Limits: a 160 MB JS heap, RENDER_TIMEOUT_MS then SIGKILL, and on Linux an
 * RSS watchdog (MAX_CHILD_RSS) plus oom_score_adj 1000, so if the container
 * runs out of memory the kernel kills the renderer, not the server. Low CPU
 * priority. The child gets no env but PATH, and runs under Node's permission
 * model: it may read only its own script and the pdfjs-dist and @napi-rs
 * packages (the canvas is a native addon), and may not write files, start
 * processes or workers, so a bug in pdfjs or Skia can't read the server's
 * secrets (/proc/<server>/environ, .env) or run anything. A crash, a kill or
 * a failed spawn always settles, so the queue moves on. (Development under
 * tsx runs it without the permission model: tsx needs the source tree.)
 */
import { fork, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setPriority } from "node:os";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const RENDER_TIMEOUT_MS = 12_000;
const CHILD_HEAP_MB = 160;
/** Development only (tsx compiles pdfjs's large files in the child first, which needs room). */
const DEV_CHILD_HEAP_MB = 768;
const MAX_CHILD_RSS = 300 * 1024 * 1024;
const WATCH_MS = 100;
/** Largest PNG accepted back (security review). */
export const MAX_PREVIEW_BYTES = 5 * 1024 * 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type RenderResult = { ok: true; png: Buffer } | { ok: false; reason: string };

/** Whether these bytes are a PNG of an accepted size. */
export function isPreviewPng(data: Buffer): boolean {
    return data.length > PNG_MAGIC.length && data.length <= MAX_PREVIEW_BYTES && data.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC);
}

export type ChildScript = { path: string; execArgv: string[]; heapMB: number };

/** Node's permission model for a bundled child: read its script and the two packages, nothing else. */
function permissionArgs(script: string): string[] {
    const require = createRequire(import.meta.url);
    const pdfjs = dirname(require.resolve("pdfjs-dist/package.json"));
    // @napi-rs/canvas and its platform package (the native addon) sit side by side under @napi-rs.
    const napi = dirname(dirname(require.resolve("@napi-rs/canvas/package.json")));
    return ["--permission", "--allow-addons", `--allow-fs-read=${script}`, `--allow-fs-read=${pdfjs}`, `--allow-fs-read=${napi}`];
}

/** The production child's settings for a bundled script (dist-server/previewChild.js; tests bundle their own). */
export const bundledChild = (path: string): ChildScript => ({ path, execArgv: permissionArgs(path), heapMB: CHILD_HEAP_MB });

/** The child script: next to the bundle (dist-server/previewChild.js), or in development the .ts run through tsx. */
function childScript(): ChildScript {
    const here = fileURLToPath(import.meta.url);
    if (here.endsWith(".ts")) return { path: fileURLToPath(new URL("./previewChild.ts", import.meta.url)), execArgv: ["--import", "tsx"], heapMB: DEV_CHILD_HEAP_MB };
    return bundledChild(fileURLToPath(new URL("./previewChild.js", import.meta.url)));
}

/** The child's resident memory from /proc (Linux), or null elsewhere. */
function rssOf(pid: number): number | null {
    try {
        const m = /VmRSS:\s+(\d+)\s+kB/.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
        return m ? Number(m[1]) * 1024 : null;
    } catch {
        return null;
    }
}

/** Kernel OOM killer: the renderer first (Linux; needs no privilege to raise), and low CPU priority. */
function deprioritize(child: ChildProcess): void {
    if (!child.pid) return;
    if (process.platform === "linux") {
        try {
            writeFileSync(`/proc/${child.pid}/oom_score_adj`, "1000");
        } catch { /* not allowed here: the watchdog and heap cap still apply */ }
    }
    try {
        setPriority(child.pid, 19);
    } catch { /* not allowed here */ }
}

/**
 * For tests: asks a bundled child to try reading these files and starting a
 * process, and answers each one's error code (ERR_ACCESS_DENIED under the
 * permission model). Nothing is read back but the codes.
 */
export function probeChild(script: ChildScript, files: string[]): Promise<{ files: (string | null)[]; spawn: string | null } | null> {
    return new Promise((resolve) => {
        const child = fork(script.path, [], {
            execArgv: [...script.execArgv, `--max-old-space-size=${script.heapMB}`],
            env: { PATH: process.env.PATH ?? "" }, serialization: "advanced", stdio: ["ignore", "ignore", "ignore", "ipc"],
        });
        const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(null); }, 10_000);
        child.once("message", (reply: any) => { clearTimeout(timer); resolve(reply?.probe ?? null); });
        child.once("exit", () => { clearTimeout(timer); resolve(null); });
        child.send({ probe: { files } });
    });
}

/** Renders the first page; always settles (never throws), with a reason when there's no preview. */
export function renderPdfPreview(pdf: Buffer, options: { timeoutMs?: number; script?: ChildScript } = {}): Promise<RenderResult> {
    const timeoutMs = options.timeoutMs ?? RENDER_TIMEOUT_MS;
    return new Promise((resolve) => {
        let settled = false;
        let child: ChildProcess;
        let timer: NodeJS.Timeout | undefined;
        let watch: NodeJS.Timeout | undefined;
        const done = (result: RenderResult) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearInterval(watch);
            if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
            resolve(result);
        };
        try {
            const script = options.script ?? childScript();
            child = fork(script.path, [], {
                execArgv: [...script.execArgv, `--max-old-space-size=${script.heapMB}`],
                env: { PATH: process.env.PATH ?? "" },
                serialization: "advanced",
                stdio: ["ignore", "ignore", "ignore", "ipc"],
            });
        } catch (err) {
            resolve({ ok: false, reason: `couldn't start the renderer: ${String((err as Error)?.message ?? err).slice(0, 150)}` });
            return;
        }
        child.once("error", (err) => done({ ok: false, reason: `renderer error: ${String(err?.message ?? err).slice(0, 150)}` }));
        child.once("exit", (code, signal) => done({ ok: false, reason: `renderer stopped (${signal ?? code})` }));
        child.once("message", (reply: any) => {
            if (reply?.ok === true && reply.png instanceof Uint8Array) {
                const png = Buffer.from(reply.png.buffer, reply.png.byteOffset, reply.png.byteLength);
                done(isPreviewPng(png) ? { ok: true, png } : { ok: false, reason: "the renderer's output isn't an accepted PNG" });
            } else {
                done({ ok: false, reason: typeof reply?.reason === "string" ? reply.reason.slice(0, 200) : "no preview" });
            }
        });
        deprioritize(child);
        timer = setTimeout(() => done({ ok: false, reason: "timed out" }), timeoutMs);
        if (process.platform === "linux") {
            watch = setInterval(() => {
                const rss = child.pid ? rssOf(child.pid) : null;
                if (rss !== null && rss > MAX_CHILD_RSS) done({ ok: false, reason: "used too much memory" });
            }, WATCH_MS);
        }
        child.send({ pdf: new Uint8Array(pdf.buffer, pdf.byteOffset, pdf.byteLength) }, (err) => {
            if (err) done({ ok: false, reason: "couldn't send the PDF to the renderer" });
        });
    });
}
