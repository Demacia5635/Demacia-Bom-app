/**
 * One work-order line's files (#40): its G-code and pictures, and its part's
 * drawings, with their states. Signed-in members add and replace files; the
 * admin can make one obsolete or restore a removed one (30 days).
 *
 * Security review (phase 5): names, labels and people are React text only;
 * downloads go through productionFiles.ts (with the session, saved with
 * a.download, never opened); only PNG / JPEG / WebP pictures are shown, from
 * blob URLs revoked on hide and on close; obsolete and removed files have no
 * download control at all.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isolate } from "../../../../shared/i18n/language";
import RecordDialog from "../../../components/RecordDialog";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { useAdminAccess } from "../../../auth/adminUnlock";
import { showErrorToast } from "../../../util/errorToast";
import { showToast } from "../../../../shared/util/misc/toast";
import {
  ACCEPT,
  downloadable,
  downloadName,
  fetchFileBlob,
  filesOfPart,
  isOpen,
  isShownPicture,
  MAX_FILE_BYTES,
  restoreFile,
  saveBlob,
  trashFile,
  uploadFile,
  type FileKind,
  type ProductionFile,
  type WorkOrderFiles,
} from "../../../util/workOrders/productionFiles";
import { strings } from "./files.strings";
import { fileDate, stateText } from "./fileState";

type Key = keyof typeof strings.en;

/** "18 KB" / "1.2 MB", kept left-to-right inside Hebrew. */
const sizeText = (bytes: number) =>
  `\u2066${bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`}\u2069`;

const PENDING_KEYS: Record<string, Key> = {
  geometry: "pendingGeometry",
  revision: "pendingRevision",
  leftBom: "pendingLeftBom",
  partGone: "pendingPartGone",
  newDrawing: "pendingNewer",
};

/** Open files first (pending, then up to date), then old, then obsolete and removed; newest first in each. */
const RANK: Record<string, number> = { pending: 0, current: 1, old: 2, obsolete: 3 };
const sorted = (files: ProductionFile[]) =>
  [...files].sort(
    (a, b) =>
      (a.trashedAt ? 4 : RANK[a.state] ?? 3) - (b.trashedAt ? 4 : RANK[b.state] ?? 3) ||
      String(b.createdAt).localeCompare(String(a.createdAt)),
  );

/** The Onshape drawing tab (built by the server from checked IDs); only a cad.onshape.com document address. */
const onshapeTab = (url?: string) => (url && /^https:\/\/cad\.onshape\.com\/documents\/[0-9a-f]{24}\/[wvm]\/[0-9a-f]{24}\/e\/[0-9a-f]{24}$/.test(url) ? url : null);

const TONES = {
  ok: "text-green-600 dark:text-green-400",
  warn: "text-amber-600 dark:text-amber-400 font-semibold",
  muted: "opacity-70",
  bad: "text-red-600 dark:text-red-400",
};

interface LineFilesDialogProps {
  workOrderID: string;
  partID: string;
  /** The part's name and catalog number, for the title. */
  title: string;
  files: WorkOrderFiles | null;
  /** A hidden (deleted) work order: look only. */
  readOnly: boolean;
  /** After a change: load the work order's files again. */
  onChanged: () => void;
  onClose: () => void;
}

export default function LineFilesDialog({ workOrderID, partID, title, files, readOnly, onChanged, onClose }: LineFilesDialogProps) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const mine = filesOfPart(files, partID);
  const sections: { kind: FileKind; heading: Key; add: Key; note?: Key }[] = [
    { kind: "gcode", heading: "sectionGcode", add: "addGcode" },
    { kind: "picture", heading: "sectionPictures", add: "addPicture" },
    { kind: "drawing", heading: "sectionDrawings", add: "addDrawing", note: "drawingsNote" },
  ];
  const anyRemoved = [...mine.gcode, ...mine.picture, ...mine.drawing].some((f) => f.trashedAt);

  return (
    <RecordDialog onClose={onClose}>
      <div className={`border rounded-2xl p-4 sm:p-6 space-y-5 ${theme.cardWithText}`}>
        <h2 className={`text-lg font-bold pe-24 break-words ${theme.textHeading}`}>{t("dialogTitle", { name: isolate(title) })}</h2>
        {!files && <p className={`text-sm ${theme.textMuted}`}>{t("filesLoading")}</p>}
        {files &&
          sections.map((s) => (
            <section key={s.kind} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-xs font-semibold uppercase tracking-wide ${theme.textLabel}`}>{t(s.heading)}</h3>
                {!readOnly && (
                  <UploadButton label={t(s.add)} kind={s.kind} onFile={(file) => upload(workOrderID, partID, s.kind, file, undefined, t, onChanged)} />
                )}
              </div>
              {s.note && <p className={`text-xs ${theme.textMuted}`}>{t(s.note)}</p>}
              {mine[s.kind].length === 0 ? (
                <p className={`text-sm ${theme.textMuted}`}>{t("none")}</p>
              ) : (
                <ul className={`divide-y divide-zinc-500/25 rounded-lg border ${theme.border}`}>
                  {sorted(mine[s.kind]).map((f) => (
                    <FileItem key={f.id} file={f} workOrderID={workOrderID} readOnly={readOnly} onChanged={onChanged} />
                  ))}
                </ul>
              )}
            </section>
          ))}
        {anyRemoved && <p className={`text-xs ${theme.textMuted}`}>{t("restoreNote")}</p>}
      </div>
    </RecordDialog>
  );
}

async function upload(
  workOrderID: string,
  partID: string,
  kind: FileKind,
  file: File,
  replace: { id: string; as: "old" | "obsolete" } | undefined,
  t: (key: Key, vars?: Record<string, string>) => string,
  onChanged: () => void,
): Promise<void> {
  if (file.size > MAX_FILE_BYTES) {
    showToast(t("tooBig", { name: file.name }), "error");
    return;
  }
  showToast(t("uploading", { name: file.name }), "info");
  try {
    await uploadFile(workOrderID, partID, kind, file, replace);
    showToast(t("uploaded", { name: file.name }), "success");
  } catch (err) {
    showErrorToast(t("couldntUpload", { name: file.name }), err, "Adding a work-order file");
  } finally {
    onChanged();
  }
}

/** A button that picks one file of the kind (the server checks the bytes). */
function UploadButton({ label, kind, onFile, className }: { label: string; kind: FileKind; onFile: (file: File) => Promise<void>; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className={className ?? "px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold"}
      >
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT[kind]}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            await onFile(file);
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}

function FileItem({ file, workOrderID, readOnly, onChanged }: { file: ProductionFile; workOrderID: string; readOnly: boolean; onChanged: () => void }) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const { allowed: admin } = useAdminAccess();
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  /** When the dialog showed this file: whether it can still be restored (the server checks again). */
  const [openedAt] = useState(() => Date.now());
  /** A shown picture's blob URL; revoked when hidden or when the dialog closes. */
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture);
  }, [picture]);

  const state = stateText(file, t);
  const removed = !!file.trashedAt;
  const canDownload = downloadable(file);
  const tab = file.kind === "drawing" ? onshapeTab(file.onshapeURL) : null;
  const button = `px-2 py-0.5 rounded border text-xs hover:bg-zinc-500/10 disabled:opacity-50 ${theme.border}`;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    run(async () => {
      try {
        saveBlob(await fetchFileBlob(file.id), downloadName(file));
      } catch (err) {
        showErrorToast(t("couldntDownload"), err, "Downloading a work-order file");
        onChanged(); // e.g. it became obsolete meanwhile
      }
    });

  const togglePicture = () => {
    if (picture) {
      setPicture(null);
      return;
    }
    void run(async () => {
      try {
        const blob = await fetchFileBlob(file.id);
        // Shown only when the server's type and the record's agree on a picture type; anything else is saved.
        if (isShownPicture(blob, file)) setPicture(URL.createObjectURL(blob));
        else saveBlob(blob, downloadName(file));
      } catch (err) {
        showErrorToast(t("couldntDownload"), err, "Showing a work-order picture");
      }
    });
  };

  const restore = (as: "old" | "current") =>
    run(async () => {
      try {
        await restoreFile(file.id, as);
        showToast(t("restored", { name: file.label || file.name }), "success");
      } catch (err) {
        showErrorToast(t("couldntRestore"), err, "Restoring a work-order file");
      } finally {
        onChanged();
      }
    });

  const trash = () =>
    run(async () => {
      try {
        await trashFile(file.id);
        showToast(t("madeObsolete", { name: file.label || file.name }), "success");
      } catch (err) {
        showErrorToast(t("couldntTrash"), err, "Making a work-order file obsolete");
      } finally {
        setConfirmTrash(false);
        onChanged();
      }
    });

  const pendingWhy = file.state === "pending" && file.pendingReason ? PENDING_KEYS[file.pendingReason] : undefined;
  const metaVars = { size: sizeText(file.size), name: file.uploadedBy || t("someone"), date: fileDate(file.createdAt) };
  const meta = Number.isInteger(file.revision) ? t("meta", { ...metaVars, revision: String(file.revision) }) : t("metaNoRevision", metaVars);
  const restorable = removed && admin && !readOnly && (!file.restoreUntil || Date.parse(file.restoreUntil) > openedAt);

  return (
    <li className={`p-2.5 sm:p-3 space-y-1.5 text-sm ${file.state === "pending" && !removed ? "bg-amber-500/10" : ""}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={`font-medium break-all ${removed || file.state === "obsolete" ? "line-through opacity-70" : ""}`}>
          <bdi>{file.label || file.name}</bdi>
        </span>
        <span className={`text-xs ${TONES[state.tone]}`}>{state.text}</span>
      </div>
      {/* Its Drive name; not while pending (that name still says how it was saved, e.g. "Up to date"). */}
      {file.name && file.label && file.name !== file.label && file.state !== "pending" && (
        <div className={`text-xs font-mono break-all ${theme.textMuted}`}>
          <bdi dir="ltr">{file.name}</bdi>
        </div>
      )}
      <div className={`text-xs ${theme.textMuted}`}>{meta}</div>
      {pendingWhy && (
        <div className="text-xs text-amber-700 dark:text-amber-300">
          {t(pendingWhy)}. {t("pendingHint")}
        </div>
      )}
      {removed && (
        <div className="text-xs text-red-600 dark:text-red-400">
          {file.trashedBy
            ? t("trashedLine", { name: file.trashedBy, date: fileDate(file.trashedAt), until: fileDate(file.restoreUntil) })
            : t("trashedLineNoName", { date: fileDate(file.trashedAt), until: fileDate(file.restoreUntil) })}
        </div>
      )}
      <Row>
        {canDownload && (
          <button type="button" disabled={busy} onClick={download} className={button}>
            {t("download")}
          </button>
        )}
        {canDownload && file.kind === "picture" && (
          <button type="button" disabled={busy} onClick={togglePicture} className={button}>
            {picture ? t("hide") : t("show")}
          </button>
        )}
        {tab && (
          <a href={tab} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline">
            {t("openDrawingTab")}
          </a>
        )}
        {!readOnly && isOpen(file) && !replacing && (
          <button type="button" disabled={busy} onClick={() => setReplacing(true)} className={button}>
            {t("replace")}
          </button>
        )}
        {replacing && (
          <>
            {(["old", "obsolete"] as const).map((as) => (
              <UploadButton
                key={as}
                kind={file.kind}
                label={t(as === "old" ? "replaceAsOld" : "replaceAsObsolete")}
                className={button}
                onFile={async (picked) => {
                  setReplacing(false);
                  await upload(workOrderID, file.partID, file.kind, picked, { id: file.id, as }, t, onChanged);
                }}
              />
            ))}
            <button type="button" onClick={() => setReplacing(false)} className={button}>
              {t("cancel")}
            </button>
          </>
        )}
        {admin && !readOnly && !removed && file.state !== "obsolete" && !confirmTrash && (
          <button type="button" disabled={busy} onClick={() => setConfirmTrash(true)} className={`${button} text-red-600 dark:text-red-400`}>
            {t("makeObsolete")}
          </button>
        )}
        {confirmTrash && (
          <>
            <span className="text-xs text-red-600 dark:text-red-400">{t("makeObsoleteConfirm")}</span>
            <button type="button" disabled={busy} onClick={() => void trash()} className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50">
              {t("makeObsolete")}
            </button>
            <button type="button" onClick={() => setConfirmTrash(false)} className={button}>
              {t("cancel")}
            </button>
          </>
        )}
        {restorable && (
          <>
            <button type="button" disabled={busy} onClick={() => void restore("old")} className={button}>
              {t("restoreOld")}
            </button>
            <button type="button" disabled={busy} onClick={() => void restore("current")} className={button}>
              {t("restoreCurrent")}
            </button>
          </>
        )}
      </Row>
      {picture && <img src={picture} alt={file.label || file.name} className="max-h-64 max-w-full rounded border border-zinc-500/30 bg-white object-contain" />}
    </li>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2">{children}</div>;
