/**
 * Admin (#40): makes the missing drawing previews, the first page of each
 * drawing PDF as a PNG that the Files dialog shows like a picture
 * (POST /api/admin/production-files/previews). The server has no dry run: it
 * queues at once and answers with counts, so the button asks first. Safe to
 * run again: only drawings still without a preview are queued; "skipped"
 * means the server's queue was full (run it again in a minute).
 */
import { useState } from "react";
import { adminFetch } from "../../../auth/adminUnlock";
import { errorNote } from "../../../util/errorToast";
import { useThemeClasses } from "../../../hooks/useThemeClasses";

/** The server's reply (server/controllers/admin/productionFilesAdmin.ts). */
interface PreviewCounts {
  drawings: number;
  withPreview: number;
  queued: number;
  skipped: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function DrawingPreviewsSection({ className }: { className: string }) {
  const theme = useThemeClasses();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PreviewCounts | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      setDone(await adminFetch<PreviewCounts>("/admin/production-files/previews", { method: "POST", body: "{}" }));
    } catch (err) {
      setError(errorNote("Couldn't start the drawing previews", err, "Making drawing previews"));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const button = "px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50";
  return (
    <section className={`${className} space-y-2`}>
      <h2 className={`text-xs font-semibold uppercase tracking-wide ${theme.textMuted}`}>Drawing previews</h2>
      <p className={`text-sm ${theme.textLabel}`}>
        New drawings get a picture of their first page by themselves. This makes it for the drawings that don&apos;t have one yet (older ones,
        or ones that failed). The server draws them in the background, one at a time.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {!asking ? (
          <button type="button" disabled={busy} onClick={() => setAsking(true)} className={`${button} border hover:bg-zinc-500/10 ${theme.border}`}>
            Make missing drawing previews
          </button>
        ) : (
          <>
            <span className={`text-sm ${theme.textLabel}`}>Queue a preview for every drawing without one?</span>
            <button type="button" disabled={busy} onClick={() => void go()} className={`${button} bg-blue-600 hover:bg-blue-500 text-white`}>
              {busy ? "Starting…" : "Make them"}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className={`${button} border hover:bg-zinc-500/10 ${theme.border}`}>
              Cancel
            </button>
          </>
        )}
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      {done && (
        <p className="text-sm text-green-500">
          {done.queued > 0
            ? `✓ ${plural(done.queued, "preview", "previews")} queued; they appear in the Files dialog within a few minutes.`
            : "✓ Nothing to make."}{" "}
          {`${done.withPreview} of ${plural(done.drawings, "drawing", "drawings")} already had one.`}
          {done.skipped > 0 && <span className="text-amber-500">{` ${done.skipped} skipped: the server's queue was full. Run it again in a minute.`}</span>}
        </p>
      )}
    </section>
  );
}
