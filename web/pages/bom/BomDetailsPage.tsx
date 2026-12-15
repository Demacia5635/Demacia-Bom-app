import { errorNote, showErrorToast } from "../../util/errorToast";
import { useEffect, useMemo, useState, useRef, type MouseEvent } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import Table from "../../../shared/table/Table";
import { fetchFromApi, type ApiError } from "../../../shared/util/api/ApiService";
import type { BomModel, PartModel } from "../../../shared/util/misc/models";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";
import MainBomDataUI from "./MainBomDataUI";
import SubAssemblySummary from "./SubAssemblySummary";
import { buildBomColumns, englishT } from "./BomColumns";
import PartPortal from "../parts/searchParts/PartPortal";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import { loadBomTree, workOrderLines, type BomTree } from "../../../shared/util/bom/bomTree";
import { useThemeSync } from "../../hooks/useThemeSync";
import { partDisplayName } from "../../util/partDisplayName";
import { readShowSize, writeShowSize } from "../../../shared/util/parts/partSize";
import ImageLightbox from "../../../shared/components/ImageLightbox";
import RecordDialog from "../../components/RecordDialog";
import { useRowContextMenu } from "../../../shared/table/hooks/useRowContextMenu";
import { useDebouncedFieldSave } from "../../hooks/useDebouncedFieldSave";
import ErrorBanner, { ErrorText } from "../../components/ErrorBanner";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { showToast } from "../../../shared/util/misc/toast";
import { usePartInAddress } from "../../hooks/usePartInAddress";
import SaveStatus from "../../components/SaveStatus";
import { SkeletonTable } from "../../components/Skeleton";
import BomWorkOrders from "./BomWorkOrders";
import { bomPath, readTrail } from "../../util/bomTrail";
import BomBreadcrumbs from "./BomBreadcrumbs";
import BomUsedIn from "./BomUsedIn";
import { recordTitle, useDocumentTitle } from "../../hooks/useDocumentTitle";
import { downloadTableCsv, safeFileName } from "../../util/export/exportCsv";
import { DriveMenuItem } from "../../components/DriveFileMenu";
import { driveFileOfCell } from "../shared/partColumns";
import { isPurchasedPart } from "../../../shared/util/misc/models";
import RecordCardList, { CardViewToggle } from "../../components/RecordCardList";
import { usePhoneCards } from "../../hooks/usePhoneCards";
import { revisionLabel } from "../../util/partRevision";
import { readOnlyColumns, useSession } from "../../auth/auth";
import { kgToGrams } from "../../util/mass";
import { BOM_SAVED_PART_FIELDS } from "../../util/partEditFields";
import { Network } from "lucide-react";
import { isolate, useLanguage } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";

/** Part fields the table edits and saves (only the changed ones are sent); never mass or size (Onshape's). */
const SAVED_PART_FIELDS = BOM_SAVED_PART_FIELDS satisfies readonly (keyof BomTableRow)[];

/**
 * How the BOM's sub-assemblies are shown:
 * - single: one level, each sub-assembly is a row like a part.
 * - structured: each sub-assembly opens (▶) to show its own parts and sub-assemblies.
 * - flattened: structured with every sub-assembly already open.
 */
type BomView = "single" | "structured" | "flattened";

// Onshape's names for these views; the tooltips say what each shows (strings keys).
const BOM_VIEWS: { key: BomView; label: "viewSingle" | "viewStructured" | "viewFlattened"; title: "viewSingleTitle" | "viewStructuredTitle" | "viewFlattenedTitle" }[] = [
  { key: "single", label: "viewSingle", title: "viewSingleTitle" },
  { key: "structured", label: "viewStructured", title: "viewStructuredTitle" },
  { key: "flattened", label: "viewFlattened", title: "viewFlattenedTitle" },
];

const VIEW_STORAGE_KEY = "bomDetailsView";

function savedView(): BomView {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (BOM_VIEWS.some((v) => v.key === saved)) return saved as BomView;
  } catch { /* storage blocked: default view */ }
  return "single";
}

/**
 * The table rows of `tree` in `view`. Quantities are per parent, as in Onshape's
 * structured BOM. A sub-assembly row's id is its path from the root, so the same
 * sub-assembly used in two places opens and closes on its own; a part's id is
 * its part id, so an edit shows on every row of that part.
 */
function buildBomRows(tree: BomTree, view: BomView): BomTableRow[] {
  const rows: BomTableRow[] = [];

  const addBom = (bom: BomModel, parentRowId: string | null, path: string[]) => {
    for (const sub of bom.subAssemblies || []) {
      const record = tree.boms.get(sub.bomID) ?? null;
      const subPath = [...path, sub.bomID];
      const rowId = `sub-${subPath.join("/")}`;
      rows.push({
        id: rowId,
        parentId: parentRowId,
        isExpanded: view === "flattened",
        isSubAssembly: true,
        subBomId: sub.bomID,
        avatar: recordImageSrc(record),
        name: partDisplayName(record, sub.bomID),
        catalogNumber: record?.catalogNumber || "",
        revision: "—", // parts have revisions; assemblies don't
        description: record?.description || "",
        engineer: record?.engineer || "",
        material: "-",
        mass: 0,
        price: 0,
        quantity: sub.quantity || 1,
        comments: record?.comments || "",
        documentID: record?.onshapeID?.documentID || "",
        wvmType: record?.onshapeID?.wvmType || "w",
        wvmID: record?.onshapeID?.wvmID || "",
        elementID: record?.onshapeID?.elementID || "",
        entityID: record?.onshapeID?.bomID || record?.id || sub.bomID,
        onshapeURL: record?.onshapeURL || "",
        exportSTL: "",
        exportParasolid: "",
        vendor: record?.vendor || "",
        markedStandard: !!record?.markedStandard,
      });
      // `path` guards against a BOM that (wrongly) contains itself.
      if (view !== "single" && record && !path.includes(sub.bomID)) addBom(record, rowId, subPath);
    }

    for (const p of bom.parts || []) {
      // A part missing from the database shows as a plain row with its ID.
      const part = tree.parts.get(p.partID) ?? ({ id: p.partID } as PartModel);
      rows.push({
        id: `part-${p.partID}`,
        parentId: parentRowId,
        isExpanded: false,
        isSubAssembly: false,
        avatar: recordImageSrc(part),
        name: partDisplayName(part, p.partID),
        catalogNumber: part.catalogNumber || "",
        revision: revisionLabel(part),
        description: part.description || "",
        engineer: part.engineer || "",
        material: part.material || "",
        mass: kgToGrams(part.mass), // shown in grams; stored in kg
        size: part.size || "",
        price: part.price || 0,
        quantity: p.quantity || 1,
        comments: part.comments || "",
        documentID: part.onshapeID?.documentID || "",
        wvmType: part.onshapeID?.wvmType || "w",
        wvmID: part.onshapeID?.wvmID || "",
        elementID: part.onshapeID?.elementID || "",
        entityID: p.partID,
        onshapeURL: part.onshapeURL || "",
        exportSTL: part.stlLink || "",
        exportParasolid: part.parasolidLink || "",
        vendor: part.vendor || "",
        isStandardContent: !!part.isStandardContent,
        markedStandard: !!part.markedStandard,
      });
    }
  };

  addBom(tree.root, null, [tree.rootId]);
  return rows;
}

export default function BomDetailsPage() {
  const t = strings.useT();
  const language = useLanguage();
  // The columns in the language picked; without Size when "Show size" is off.
  const bomColumns = useMemo(() => {
    void language; // rebuilt (labels) when the language changes
    return buildBomColumns();
  }, [language]);
  const columnsWithoutSize = useMemo(() => bomColumns.filter((c) => c.key !== "size"), [bomColumns]);
  const { bomId } = useParams<{ bomId: string }>();
  // The assemblies above this one you came through (?trail=), for the breadcrumbs.
  const [searchParams] = useSearchParams();
  const trail = readTrail(searchParams);
  const navigate = useNavigate();

  // The app's theme toggle (like every other page), not the OS setting.
  const { isLight } = useThemeSync();
  const theme = useThemeClasses();

  const [rows, setRows] = useState<BomTableRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);
  /** Failed cell saves by part id (each cleared when that part saves). */
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [mainBomData, setMainBomData] = useState<BomModel | null>(null);
  // Browser tab: "<assembly name> - BOM" (else its catalog number).
  useDocumentTitle(mainBomData ? recordTitle(t("docTitleKind"), mainBomData.name, mainBomData.catalogNumber) : null);

  const [selectedPart, setSelectedPart] = useState<PartModel | null>(null);
  // ?part=<id> opens that part's Part Portal, and the address follows it (shareable link).
  usePartInAddress(selectedPart, setSelectedPart);
  /** "Show Part Data" of a made sub-assembly (only a BOM record): read-only summary. */
  const [selectedSubBom, setSelectedSubBom] = useState<BomModel | null>(null);
  const { menu: contextMenu, openFor: openContextMenu, close: closeContextMenu } = useRowContextMenu<BomTableRow>();
  const [enlargedImageSrc, setEnlargedImageSrc] = useState<string | null>(null);
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [tree, setTree] = useState<BomTree | null>(null);
  const tableAreaRef = useRef<HTMLDivElement>(null);
  // The header's totals: distinct parts and pieces for one assembly (QW11).
  const treeTotals = useMemo(() => {
    if (!tree) return undefined;
    try {
      const { totals } = workOrderLines(tree);
      return { parts: totals.size, quantity: [...totals.values()].reduce((a, b) => a + b, 0) };
    } catch {
      return undefined; // a BOM that contains itself: the table says what's wrong
    }
  }, [tree]);
  const [view, setView] = useState<BomView>(savedView);
  // Phones: cards instead of the table (unless "Table view" was picked).
  const phone = usePhoneCards();
  // Signed out: look only (no edits, no work orders).
  const session = useSession();
  // The cards: the BOM's own rows, sorted like the table opens (catalog #);
  // flattened, every part instead (rows inside sub-assemblies are hidden otherwise).
  const cardRows = useMemo(() => {
    const list = view === "flattened" ? rows.filter((r) => !r.isSubAssembly) : rows.filter((r) => !r.parentId);
    return [...list].sort((a, b) => (a.catalogNumber || "").localeCompare(b.catalogNumber || "", undefined, { numeric: true }));
  }, [rows, view]);
  /** "Show size" checkbox, shared with the work-order page (remembered in this browser). */
  const [showSize, setShowSize] = useState(readShowSize);
  useEffect(() => writeShowSize(showSize), [showSize]);

  // Edits go out shortly after the last change, per part and only the changed
  // fields: the rest of the record (e.g. a newer publish from the extension) is
  // left as it is. A failed save is shown, and retried with the part's next edit.
  const queuePartSave = useDebouncedFieldSave({
    trackAs: "part",
    save: (partId, changes) =>
      fetchFromApi(`/db/part/id/${encodeURIComponent(partId)}`, { method: "POST", body: JSON.stringify(changes) }),
    onSaved: (partId) => setSaveErrors(({ [partId]: _done, ...rest }) => rest),
    onFailed: (partId, err: any, name) => {
      console.error("Failed to sync grid updates to part database:", err);
      setSaveErrors((prev) => ({ ...prev, [partId]: errorNote(strings.t("partNotSaved", { name: isolate(name || partId) }), err, "Saving a part") }));
    },
  });
  // Edits made on this page, per part: laid over the loaded tree when a view
  // builds its rows, so switching views shows them (the tree itself is state
  // and isn't changed in place).
  const partEditsRef = useRef<Map<string, Partial<PartModel>>>(new Map());


  // The whole assembly tree, loaded once per BOM (another BOM is a new page:
  // App.tsx keys it by id); each view builds its rows from it.
  useEffect(() => {
    if (!bomId) return;
    let cancelled = false;
    loadBomTree(bomId, (root) => { if (!cancelled) setMainBomData(root); })
      .then((loaded) => { if (!cancelled) setTree(loaded); })
      .catch((err: ApiError) => { if (!cancelled) setError(err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [bomId]);

  // A new view starts as it's defined: Structured all closed, Flattened all open.
  useEffect(() => {
    if (!tree) return;
    const edits = partEditsRef.current;
    const parts = edits.size === 0 ? tree.parts : new Map(tree.parts);
    for (const [partId, edit] of edits) parts.set(partId, { ...(parts.get(partId) ?? ({ id: partId } as PartModel)), ...edit });
    setRows(buildBomRows({ ...tree, parts }, view));
  }, [tree, view]);

  const changeView = (next: BomView) => {
    setView(next);
    try { localStorage.setItem(VIEW_STORAGE_KEY, next); } catch { /* not remembered */ }
  };

  /** A part saved in Part Portal: its rows (and the views built later) show the new values. */
  const handlePartSaved = (saved: PartModel) => {
    const fields = {
      name: partDisplayName(saved, saved.id),
      catalogNumber: saved.catalogNumber || "",
      revision: revisionLabel(saved),
      description: saved.description || "",
      engineer: saved.engineer || "",
      material: saved.material || "",
      mass: kgToGrams(saved.mass),
      price: saved.price || 0,
      comments: saved.comments || "",
    };
    partEditsRef.current.set(saved.id, {
      ...partEditsRef.current.get(saved.id),
      name: saved.name, catalogNumber: saved.catalogNumber, description: saved.description,
      engineer: saved.engineer, material: saved.material, mass: saved.mass, price: saved.price, comments: saved.comments,
    });
    setRows((current) => current.map((r) => (!r.isSubAssembly && r.entityID === saved.id ? { ...r, ...fields } : r)));
  };

  const handleTableDataChange = (newData: BomTableRow[]) => {
    if (!session) return; // signed out: nothing is saved (the cells are read-only too)
    // 1. Instantly update local table state so typing has 0 lag
    setRows(newData);

    // 2. Queue debounced database updates (old rows looked up by id in one pass)
    const oldById = new Map(rows.map((r) => [r.id, r]));
    for (let i = 0; i < newData.length; i++) {
      const newRow = newData[i];
      const oldRow = oldById.get(newRow.id);

      const changed = oldRow && !newRow.isSubAssembly && newRow.entityID
        ? SAVED_PART_FIELDS.filter((k) => oldRow[k] !== newRow[k])
        : [];
      if (changed.length > 0) {
        const partId = newRow.entityID;
        // Kept in the loaded tree too, so switching views shows the edit.
        const edits = Object.fromEntries(changed.map((k) => [k, newRow[k]])) as Partial<PartModel>;
        partEditsRef.current.set(partId, { ...partEditsRef.current.get(partId), ...edits });
        queuePartSave(partId, edits, newRow.name);
      }
    }
  };

  /**
   * The row a table element belongs to, by the row id Table puts on each tr
   * (data-row-id). Not by position: sorting, filtering and collapsing change
   * which row is where. A part used twice has the same id on both rows; either
   * one is fine here.
   */
  const rowOfElement = (el: Element): BomTableRow | undefined => {
    const rowId = el.closest("[data-row-id]")?.getAttribute("data-row-id");
    return rowId == null ? undefined : rows.find((r) => r.id === rowId);
  };

  // The pictures of the rows as shown (filter and sort), for ← / → in the viewer.
  const shownImages = () =>
      [...new Set(Array.from(tableAreaRef.current?.querySelectorAll("tr[data-row-id]") ?? [])
          .map((tr) => rowOfElement(tr)?.avatar || "")
          .filter(Boolean))];

  const handleTableClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const cellEl = target.closest(".table-td, td");
    if (!cellEl) return;

    const trEl = cellEl.closest(".table-tr, tr");
    if (!trEl) return;

    const clickedRow = rowOfElement(trEl);
    if (clickedRow) {
      // By column, not position: columns can be dragged into another order.
      if (cellEl.getAttribute("data-col-key") === "avatar") {
        setLightboxImages(shownImages());
        setEnlargedImageSrc(clickedRow.avatar || "FAILED");
      }
    }
  };

  const handleTableContextMenuCapture = (e: MouseEvent<HTMLDivElement>) => openContextMenu(e, rowOfElement);

  const handleShowPartData = async (row: BomTableRow) => {
    closeContextMenu();
    // A sub-assembly marked standard (a motor...) is also saved as a part with
    // its BOM id; one the team makes has only its BOM record.
    const subBomId = row.isSubAssembly ? row.subBomId : undefined;
    const partId = subBomId || row.entityID;
    if (!partId) return;

    try {
      const partData = await fetchFromApi<PartModel>(`/db/part/id/${encodeURIComponent(partId)}`);
      setSelectedPart(partData);
    } catch (err: any) {
      if (err?.statusCode === 404 && subBomId) {
        try {
          setSelectedSubBom(await fetchFromApi<BomModel>(`/db/bom/id/${encodeURIComponent(subBomId)}`));
        } catch (bomErr) {
          console.error("Failed to fetch sub-assembly data", bomErr);
          showToast(t("couldntLoadDot", { name: isolate(row.name || subBomId) }), "error");
        }
        return;
      }
      if (err?.statusCode === 404) {
        showToast(t("notInDatabase", { name: isolate(row.name || partId) }), "info");
        return;
      }
      console.error("Failed to fetch part data for modal portal", err);
      showErrorToast(t("couldntLoad", { name: isolate(row.name || partId) }), err, "Opening a part");
    }
  };

  const handleGoToSubBom = (row: BomTableRow) => {
    closeContextMenu();
    const subBomId = row.subBomId;
    if (subBomId) {
      // The row's id is its path from this BOM ("sub-<this>/<a>/<sub>"): the
      // assemblies on the way become the next page's breadcrumbs.
      const path = row.id.startsWith("sub-") ? row.id.slice(4).split("/") : [bomId ?? ""];
      navigate(bomPath(subBomId, [...trail, ...path.slice(0, -1)].filter(Boolean)));
    }
  };


  return (
    // One slim header and the table under it: the page fits the window and only the table scrolls.
    <div className={`p-3 sm:p-4 transition-colors duration-200 ${theme.page}`}>

      {mainBomData && (
        <MainBomDataUI
          bom={mainBomData}
          totals={treeTotals}
          above={<BomBreadcrumbs trail={trail} current={mainBomData} />}
          // Where it's used (QW3) and its work orders (QW4), each a link.
          below={bomId && (
            <>
              <BomUsedIn bomId={bomId} />
              {session && <BomWorkOrders bomId={bomId} />}
            </>
          )}
        />
      )}
      <div className="mb-3" />
      {Object.keys(saveErrors).length > 0 && (
        <ErrorBanner title={t("changesNotSaved")} className="mb-6 p-4 rounded-lg">
          {Object.entries(saveErrors).map(([id, message]) => <p key={id}>{message}</p>)}
        </ErrorBanner>
      )}
      {error && (
        <ErrorBanner title={t("errorLoadingBom")} className="mb-6 p-4 rounded-lg">
          <ErrorText error={error} action="Error Loading Assembly Data" />
        </ErrorBanner>
      )}

      <div className="print:hidden flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
        <span className={`text-sm ${theme.textMuted}`}>{t("view")}</span>
        <div className={`inline-flex rounded-lg border overflow-hidden ${isLight ? "border-zinc-300" : "border-zinc-700"}`} role="group" aria-label={t("bomView")}>
          {BOM_VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              title={t(v.title)}
              aria-pressed={view === v.key}
              onClick={() => changeView(v.key)}
              className={`px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                view === v.key
                  ? "bg-blue-600 text-white"
                  : isLight ? "bg-white text-zinc-700 hover:bg-zinc-100" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {t(v.label)}
            </button>
          ))}
        </div>
        {/* The same BOM as an assembly tree diagram (#/bom/:id/tree, read-only; its page links back here). */}
        {bomId && (
          <Link
            to={`/bom/${encodeURIComponent(bomId)}/tree`}
            title={t("treeDiagramTitle")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap ${isLight ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100" : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"}`}
          >
            <Network className="w-4 h-4" aria-hidden="true" />
            {t("treeDiagram")}
          </Link>
        )}
        {/* Right of the view buttons, under the title card: save status, then "Show size". */}
        <span className="ms-auto"><SaveStatus /></span>
        {phone.narrow && <CardViewToggle tableView={phone.tableView} onChange={phone.setTableView} />}
        {/* The table as shown (rows, columns, order) for Excel (QW9). */}
        <button
          type="button"
          disabled={loading || rows.length === 0 || phone.showCards}
          onClick={() => {
            if (!tableAreaRef.current) return;
            // English headers whatever the language (as the work order's CSV).
            const csvColumns = buildBomColumns(englishT).filter((c) => showSize || c.key !== "size");
            downloadTableCsv(tableAreaRef.current, csvColumns, rowOfElement, safeFileName(mainBomData?.name || "BOM", "csv"));
          }}
          title={t("exportCsvTitle")}
          className={`rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap ${theme.border} ${theme.textValue} hover:bg-zinc-500/10 disabled:opacity-50`}
        >
          {t("exportCsv")}
        </button>
        <label className={`flex items-center gap-2 cursor-pointer text-sm whitespace-nowrap ${theme.textMuted}`} title={t("showSizeTitle")}>
          <input type="checkbox" checked={showSize} onChange={(e) => setShowSize(e.target.checked)} />
          {t("showSize")}
        </label>
      </div>

      {loading ? (
        <SkeletonTable label={t("loadingBom")} columns={9} />
      ) : phone.showCards ? (
        // Phones: one card per part (tap: Part Portal); "Table view" brings the table back.
        <RecordCardList
          rows={cardRows}
          item={(row) => ({
            id: row.id,
            image: row.avatar,
            name: row.name,
            catalogNumber: row.catalogNumber,
            revision: row.isSubAssembly ? undefined : row.revision,
            quantity: row.quantity,
            tag: row.isSubAssembly ? t("subAssembly") : isPurchasedPart(row) ? t("bought") : undefined,
          })}
          onOpen={(row) => void handleShowPartData(row)}
          extra={(row) =>
            row.isSubAssembly && row.subBomId ? (
              <button type="button" onClick={() => handleGoToSubBom(row)} className="text-xs font-semibold text-blue-500 hover:underline">
                {t("openItsBomArrow")}
              </button>
            ) : null
          }
          empty={t("noParts")}
        />
      ) : (
        <div
          ref={tableAreaRef}
          onClick={handleTableClick}
          onContextMenuCapture={handleTableContextMenuCapture}
          className="relative cursor-pointer"
        >
          <Table
            data={rows}
            columnsData={session ? (showSize ? bomColumns : columnsWithoutSize) : readOnlyColumns(showSize ? bomColumns : columnsWithoutSize)}
            setData={handleTableDataChange}
            newRowFunction={undefined}
            storageKey="bom-page"
            // Standard parts (Standard Content or marked standard): a faint row tint.
            rowTone={(row) => (row.isStandardContent || row.markedStandard ? "standard" : undefined)}
            initialSort={{ key: "catalogNumber", direction: "asc" }}
            // Like Excel's freeze panes: header row + avatar and name stay visible.
            stickyHeader
            frozenColumns={2}
          />

          {contextMenu && (
            <div
              className="context-menu"
              style={{ top: contextMenu.y, left: contextMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              {contextMenu.row.isSubAssembly && (
                <button
                  type="button"
                  onClick={() => handleGoToSubBom(contextMenu.row)}
                >
                  {t("goToSubBom")}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleShowPartData(contextMenu.row)}
              >
                {t("showPartData")}
              </button>
              {(() => {
                // On the image / STL / Parasolid cell: "Open … in Google Drive".
                const file = driveFileOfCell(contextMenu.colKey, contextMenu.row, (r) => !!r.isSubAssembly);
                return file && <DriveMenuItem label={file.label} fileId={file.fileId} onDone={closeContextMenu} />;
              })()}
            </div>
          )}
        </div>
      )}

      {selectedPart && (
        <RecordDialog onClose={() => setSelectedPart(null)}>
          <PartPortal key={selectedPart.id} part={selectedPart} onSaved={handlePartSaved} />
        </RecordDialog>
      )}

      {selectedSubBom && (
        <RecordDialog onClose={() => setSelectedSubBom(null)}>
          <SubAssemblySummary bom={selectedSubBom} />
        </RecordDialog>
      )}

      <ImageLightbox src={enlargedImageSrc} images={lightboxImages} onClose={() => setEnlargedImageSrc(null)} />
    </div>
  );
}