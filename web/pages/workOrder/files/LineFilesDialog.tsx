/**
 * One work-order line's files (#40): its G-code and pictures, and its part's
 * drawings, with their states. Signed-in members add and replace files; the
 * admin can make a G-code file or picture obsolete. Obsolete means gone: an
 * obsolete file never shows here (filesOfPart leaves it out), and there's no
 * restore in the site (Drive's trash only).
 *
 * Each file is named as it is in Drive (the server's name, also the download
 * name); the name it was uploaded with is never shown.
 *
 * Security review (phase 5): names, labels and people are React text only;
 * downloads go through productionFiles.ts (with the session, saved with
 * a.download, never opened); only PNG / JPEG / WebP pictures are shown, from
 * blob URLs revoked on hide and on close; obsolete files aren't listed at
 * all. G-code and its picture show side by side, as in
 * the CNC folder; pictures show as small previews that open full size.
 * Drawings are never shown in the page (download only) and are never made
 * obsolete: a newer one replaces them as Old.
 *
 * Files can also be dropped anywhere on the dialog: each is sorted by its type
 * (kindOfDropped) and goes through the same upload() as the buttons. Where a
 * file of that kind is already in use, a short panel asks whether to add it
 * next to it or replace it (Old / Obsolete), as the Replace buttons do.
 * While the dialog is open, a file dropped outside it is never opened.
 */
import { useEffect, useRef, useState, type DragEvent as ReactDragEvent, type ReactNode } from "react";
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
  canProcess,
  processFile,
  isShownPicture,
  kindOfDropped,
  pairFiles,
  MAX_FILE_BYTES,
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

/** Open files first (pending, then up to date), then old; newest first in each. */
const RANK: Record<string, number> = { pending: 0, current: 1, old: 2 };
const sorted = (files: ProductionFile[]) =>
  [...files].sort((a, b) => (RANK[a.state] ?? 3) - (RANK[b.state] ?? 3) || String(b.createdAt).localeCompare(String(a.createdAt)));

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
  const pairs = pairFiles(mine.gcode, mine.picture);
  const canAdd = !readOnly && !!files;

  const card = useRef<HTMLDivElement>(null);
  /** Nested dragenter/dragleave pairs; the highlight shows while > 0. */
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  /** Dropped files waiting for a choice (a file of their kind is already in use). */
  const [dropped, setDropped] = useState<DroppedFile[] | null>(null);
  const [adding, setAdding] = useState(false);

  // While the dialog is open, a file dropped anywhere outside it is not opened by the browser.
  useEffect(() => {
    const block = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      if (e.type === "dragover" && e.dataTransfer && !card.current?.contains(e.target as Node)) e.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  /** Uploads each file in turn through the same upload() as the buttons, then loads the list once. */
  const addAll = async (items: DroppedFile[]) => {
    setAdding(true);
    try {
      for (const item of items) {
        const replace = item.choice === "new" ? undefined : { id: item.choice.slice(item.choice.indexOf(":") + 1), as: item.choice.startsWith("old:") ? ("old" as const) : ("obsolete" as const) };
        await upload(workOrderID, partID, item.kind, item.file, replace, t, () => {});
      }
    } finally {
      setAdding(false);
      onChanged();
    }
  };

  const onDropFiles = (list: FileList) => {
    if (!canAdd || adding || list.length === 0) return;
    const items: DroppedFile[] = Array.from(list).map((file, i) => ({ key: `${i}-${file.name}`, file, kind: kindOfDropped(file), choice: "new" }));
    if (items.some((item) => mine[item.kind].some(isOpen))) setDropped(items);
    else void addAll(items);
  };

  const dragProps = {
    onDragEnter: (e: ReactDragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth.current += 1;
      if (canAdd) setDragging(true);
    },
    onDragOver: (e: ReactDragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = canAdd && !adding ? "copy" : "none";
    },
    onDragLeave: (e: ReactDragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDrop: (e: ReactDragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      onDropFiles(e.dataTransfer.files);
    },
  };

  return (
    <RecordDialog onClose={onClose}>
      <div ref={card} {...dragProps} className={`relative border rounded-2xl p-4 sm:p-6 space-y-5 ${theme.cardWithText}`}>
        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center rounded-2xl border-2 border-dashed border-blue-500 bg-blue-500/15">
            <div className="sticky top-1/3 mt-16 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg">{t("dropHint")}</div>
          </div>
        )}
        <h2 className={`text-lg font-bold pe-24 break-words ${theme.textHeading}`}>{t("dialogTitle", { name: isolate(title) })}</h2>
        {!files && <p className={`text-sm ${theme.textMuted}`}>{t("filesLoading")}</p>}
        {dropped && (
          <DropPanel
            items={dropped}
            open={(kind) => mine[kind].filter(isOpen)}
            busy={adding}
            onChange={setDropped}
            onAdd={() => {
              const items = dropped;
              setDropped(null);
              void addAll(items);
            }}
            onCancel={() => setDropped(null)}
          />
        )}
        {files && (
          <>
            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-xs font-semibold uppercase tracking-wide ${theme.textLabel}`}>{t("sectionGcodePictures")}</h3>
                {!readOnly && (
                  <>
                    <UploadButton label={t("addGcode")} kind="gcode" onFile={(file) => upload(workOrderID, partID, "gcode", file, undefined, t, onChanged)} />
                    <UploadButton label={t("addPicture")} kind="picture" onFile={(file) => upload(workOrderID, partID, "picture", file, undefined, t, onChanged)} />
                  </>
                )}
              </div>
              {pairs.length === 0 ? (
                <p className={`text-sm ${theme.textMuted}`}>{t("none")}</p>
              ) : (
                <ul className={`divide-y divide-zinc-500/25 rounded-lg border ${theme.border}`}>
                  {pairs.map((pair) => (
                    <li key={pair.key}>
                      {pair.gcode && pair.picture ? (
                        // A pair: the G-code's entry with the picture's under it, and the picture itself on the
                        // right, filling that side's height (on a phone: the picture on top, then both entries).
                        <div className="flex flex-col sm:flex-row">
                          <div className="order-2 sm:order-1 flex-1 min-w-0 divide-y divide-zinc-500/25">
                            <FileItem file={pair.gcode} workOrderID={workOrderID} readOnly={readOnly} onChanged={onChanged} />
                            <FileItem file={pair.picture} workOrderID={workOrderID} readOnly={readOnly} onChanged={onChanged} preview={false} />
                          </div>
                          <div className="order-1 sm:order-2 h-56 sm:h-auto sm:w-80 shrink-0 p-2.5 sm:p-3 sm:border-s border-zinc-500/25">
                            {downloadable(pair.picture) && <PicturePreview id={pair.picture.id} mimeType={pair.picture.mimeType} alt={downloadName(pair.picture)} fill />}
                          </div>
                        </div>
                      ) : (
                        <FileItem file={(pair.gcode ?? pair.picture)!} workOrderID={workOrderID} readOnly={readOnly} onChanged={onChanged} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-xs font-semibold uppercase tracking-wide ${theme.textLabel}`}>{t("sectionDrawings")}</h3>
                {!readOnly && (
                  <UploadButton label={t("addDrawing")} kind="drawing" onFile={(file) => upload(workOrderID, partID, "drawing", file, undefined, t, onChanged)} />
                )}
              </div>
              <p className={`text-xs ${theme.textMuted}`}>{t("drawingsNote")}</p>
              {mine.drawing.length === 0 ? (
                <p className={`text-sm ${theme.textMuted}`}>{t("none")}</p>
              ) : (
                <ul className={`divide-y divide-zinc-500/25 rounded-lg border ${theme.border}`}>
                  {sorted(mine.drawing).map((f) => (
                    <li key={f.id}>
                      <FileItem file={f} workOrderID={workOrderID} readOnly={readOnly} onChanged={onChanged} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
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

/** How a file can be replaced: drawings only as Old (they're never obsolete: a newer one is coming). */
const replaceChoices = (kind: FileKind): ("old" | "obsolete")[] => (kind === "drawing" ? ["old"] : ["old", "obsolete"]);

/** Whether a drag carries files (not text or a link dragged inside the page). */
const carriesFiles = (data: DataTransfer | null) => !!data && Array.from(data.types).includes("Files");

/** A dropped file, its section, and what happens to the file of that kind in use: "new", "old:<id>" or "obsolete:<id>". */
interface DroppedFile {
  key: string;
  file: File;
  kind: FileKind;
  choice: string;
}

const SECTION_KEYS: Record<FileKind, Key> = { gcode: "sectionGcode", picture: "sectionPictures", drawing: "sectionDrawings" };

/** Where each dropped file goes, and for a kind already in use: add next to it, or replace it as Old / Obsolete. */
function DropPanel({
  items,
  open,
  busy,
  onChange,
  onAdd,
  onCancel,
}: {
  items: DroppedFile[];
  open: (kind: FileKind) => ProductionFile[];
  busy: boolean;
  onChange: (items: DroppedFile[]) => void;
  onAdd: () => void;
  onCancel: () => void;
}) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const targets = items.map((item) => item.choice.slice(item.choice.indexOf(":") + 1)).filter((_, i) => items[i].choice !== "new");
  const clash = new Set(targets).size !== targets.length;
  const button = `px-2.5 py-1 rounded-lg border text-xs hover:bg-zinc-500/10 ${theme.border}`;
  return (
    <section className="space-y-3 rounded-lg border-2 border-blue-500/60 p-3">
      <h3 className={`text-sm font-semibold ${theme.textHeading}`}>{t("dropTitle")}</h3>
      <ul className="space-y-2.5">
        {items.map((item, i) => {
          const inUse = open(item.kind);
          return (
            <li key={item.key} className="space-y-1 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-medium break-all">
                  <bdi>{item.file.name}</bdi>
                </span>
                <span className="rounded bg-blue-600 px-1.5 py-0.5 text-xs font-semibold text-white">{t(SECTION_KEYS[item.kind])}</span>
              </div>
              {inUse.length > 0 && (
                <>
                  <p className={`text-xs ${theme.textMuted}`}>{t("dropChooseNote")}</p>
                  <select
                    value={item.choice}
                    disabled={busy}
                    onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, choice: e.target.value } : x)))}
                    className={`max-w-full rounded border px-2 py-1 text-xs ${theme.input}`}
                  >
                    <option value="new">{t("dropAddNew")}</option>
                    {inUse.flatMap((f) => [
                      <option key={`old:${f.id}`} value={`old:${f.id}`}>
                        {t("dropReplaceOld", { name: downloadName(f) })}
                      </option>,
                      ...(replaceChoices(f.kind).includes("obsolete")
                        ? [
                            <option key={`obsolete:${f.id}`} value={`obsolete:${f.id}`}>
                              {t("dropReplaceObsolete", { name: downloadName(f) })}
                            </option>,
                          ]
                        : []),
                    ])}
                  </select>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {clash && <p className="text-xs text-red-600 dark:text-red-400">{t("dropSameTarget")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || clash} onClick={onAdd} className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold">
          {t("dropAdd")}
        </button>
        <button type="button" onClick={onCancel} className={button}>
          {t("cancel")}
        </button>
      </div>
    </section>
  );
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

function FileItem({
  file,
  workOrderID,
  readOnly,
  onChanged,
  className = "",
  preview = true,
}: {
  file: ProductionFile;
  workOrderID: string;
  readOnly: boolean;
  onChanged: () => void;
  className?: string;
  /** Its small picture preview; off when the pair shows the picture large beside it. */
  preview?: boolean;
}) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const { allowed: admin } = useAdminAccess();
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [processing, setProcessing] = useState(false);

  const state = stateText(file, t);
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

  const process = () =>
    run(async () => {
      setProcessing(true);
      try {
        await processFile(workOrderID, file.id);
        showToast(t("processed", { name: downloadName(file) }), "success");
      } catch (err) {
        showErrorToast(t("couldntProcess"), err, "Processing a G-code");
      } finally {
        setProcessing(false);
        onChanged();
      }
    });

  const trash = () =>
    run(async () => {
      try {
        await trashFile(file.id);
        showToast(t("madeObsolete", { name: downloadName(file) }), "success");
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

  return (
    <div className={`p-2.5 sm:p-3 space-y-1.5 text-sm ${file.state === "pending" ? "bg-amber-500/10" : ""} ${className}`}>
      {preview && canDownload && file.kind === "picture" && <PicturePreview id={file.id} mimeType={file.mimeType} alt={downloadName(file)} />}
      {/* A drawing's first page, drawn by the server as a PNG (previewId); the PDF itself is never shown in the page. */}
      {canDownload && file.kind === "drawing" && file.previewId && <PicturePreview id={file.previewId} mimeType="image/png" alt={downloadName(file)} />}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium break-all">
          <bdi dir="ltr">{downloadName(file)}</bdi>
        </span>
        <span className={`text-xs ${TONES[state.tone]}`}>{state.text}</span>
        {file.processedFrom && <span className={`text-xs ${theme.textMuted}`}>{t("processedTag")}</span>}
      </div>
      <div className={`text-xs ${theme.textMuted}`}>{meta}</div>
      {pendingWhy && (
        <div className="text-xs text-amber-700 dark:text-amber-300">
          {t(pendingWhy)}. {t("pendingHint")}
        </div>
      )}
      <Row>
        {canDownload && (
          <button type="button" disabled={busy} onClick={download} className={button}>
            {t("download")}
          </button>
        )}
        {tab && (
          <a href={tab} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline">
            {t("openDrawingTab")}
          </a>
        )}
        {!readOnly && canProcess(file) && !replacing && (
          <button type="button" disabled={busy} onClick={() => void process()} title={t("processTitle")} className={button}>
            {processing ? t("processing") : t("process")}
          </button>
        )}
        {!readOnly && isOpen(file) && !replacing && (
          <button type="button" disabled={busy} onClick={() => setReplacing(true)} className={button}>
            {t("replace")}
          </button>
        )}
        {replacing && (
          <>
            {replaceChoices(file.kind).map((as) => (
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
        {admin && !readOnly && file.kind !== "drawing" && !confirmTrash && (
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
      </Row>
    </div>
  );
}

/**
 * A small preview: a picture, or a drawing's server-made first page (PNG).
 * Loaded with the session into a blob URL (revoked on unmount), once per id.
 * Shown only when the type the server sent is a picture type and equals the
 * expected one (the record's, or image/png for a drawing's preview); otherwise
 * nothing shows (Download still works). Clicking it opens it full size over
 * the dialog; Escape or a click closes it.
 */
function PicturePreview({ id, mimeType, alt, fill = false }: { id: string; mimeType?: string; alt: string; /** Fill the box it's in (keeping its shape) instead of a small fixed size. */ fill?: boolean }) {
  const t = strings.useT();
  const [url, setUrl] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    let made: string | null = null;
    let cancelled = false;
    fetchFileBlob(id)
      .then((blob) => {
        if (cancelled || !isShownPicture(blob, { mimeType })) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {}); // no preview; Download shows the reason
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, mimeType]);
  // Escape closes only the full-size view, not the dialog under it.
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setFull(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [full]);
  if (!url) return null;
  return (
    <>
      {fill ? (
        <button type="button" onClick={() => setFull(true)} title={t("openFull")} className="relative block h-full min-h-40 w-full rounded border border-zinc-500/30 bg-white hover:ring-2 hover:ring-blue-500">
          <img src={url} alt={alt} className="absolute inset-0 h-full w-full rounded object-contain" />
        </button>
      ) : (
        <button type="button" onClick={() => setFull(true)} title={t("openFull")} className="block rounded border border-zinc-500/30 bg-white hover:ring-2 hover:ring-blue-500">
          <img src={url} alt={alt} className="h-28 w-full max-w-56 rounded object-contain" />
        </button>
      )}
      {full && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 p-4" onClick={() => setFull(false)}>
          <img src={url} alt={alt} className="max-h-full max-w-full rounded bg-white object-contain" />
          <button type="button" onClick={() => setFull(false)} className="absolute top-3 end-3 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-lg text-xs font-semibold">
            <span aria-hidden="true">✕</span> {t("closeFull")}
          </button>
        </div>
      )}
    </>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2">{children}</div>;
