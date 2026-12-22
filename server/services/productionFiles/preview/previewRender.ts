/**
 * Renders a drawing PDF's first page to a PNG in a child process
 * (previewChild.ts), never on the request thread (security review). The PDF
 * goes over IPC; the PNG comes back the same way and is checked here.
 *
 * Limits: a 160 MB JS heap, RENDER_TIMEOUT_MS then SIGKILL, and on Linux an
 * RSS watchdog (MAX_CHILD_RSS) plus oom_score_adj 1000, so if the container
 * runs out of memory the kernel kills the renderer, not the server. Low CPU
 * priority. The child gets no env but PATH. A crash, a kill or a failed spawn
 * always settles, so the queue moves on.
 */
import { fork, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setPriority } from "node:os";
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

/** The child script: next to the bundle (dist-server/previewChild.js), or in development the .ts run through tsx. */
function childScript(): ChildScript {
    const here = fileURLToPath(import.meta.url);
    if (here.endsWith(".ts")) return { path: fileURLToPath(new URL("./previewChild.ts", import.meta.url)), execArgv: ["--import", "tsx"], heapMB: DEV_CHILD_HEAP_MB };
    return { path: fileURLToPath(new URL("./previewChild.js", import.meta.url)), execArgv: [], heapMB: CHILD_HEAP_MB };
}

/** The production child's settings for a given script (tests run a bundled child with the real limits). */
export const bundledChild = (path: string): ChildScript => ({ path, execArgv: [], heapMB: CHILD_HEAP_MB });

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
