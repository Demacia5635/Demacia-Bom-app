import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Table, { type TableApi } from "../../../shared/table/Table";
import { setUpdatedBy, type ApiError } from "../../../shared/util/api/ApiService";
import type { BomModel } from "../../../shared/util/misc/models";
import { useOnshapeClient, useOnshapeContext } from "../onshape/onshapeHostShim";
import "../styles/bomPage.css";
import { type OnshapeKey, getPublishedElsewhere, getAllRecords, getOnshapeThumbnailSrc, getMirrorAnswers, setMirrorAnswer, type MirrorAssembly } from "./api/bomApi";
import { findSameNumberGroups } from "./rows/sameParts";
import { combineSameNumber } from "./rows/copyRows";
import SameNumberNotice from "./components/table/SameNumberNotice";
import MirrorQuestion from "./components/table/MirrorQuestion";
import MirrorAnswersList, { type MirrorAnswerNames } from "./components/table/MirrorAnswersList";
import {
  applyMirrorAnswers,
  findMirrorCandidates,
  hasMirrorMarker,
  mirrorPartnerNames,
  mirrorShapeRows,
  mergedWithoutYes,
  mirrorQuestionKey,
  openMirrorQuestions,
  orderMirrorQuestions,
  unansweredMirrorRows,
  type MirrorAnswer,
  type MirrorCandidate,
  type MirrorShapes,
} from "./rows/mirrorCopies";
import { mirrorItemName, type MirrorPlace } from "./rows/mirrorLabels";
import { filtersHiding, matchesSearch } from "./rows/hidingFilters";
import NumNumDialog from "./components/dialogs/NumNumDialog";
import { canUseNumNum, withCatalogNumbers } from "./numnum/numNumPlan";
import { catalogProblemIds, suggestTreeNumbers } from "./numnum/numberSuggestions";
import { tNumNum } from "../i18n/texts/numNum";
import { useGoogleUser } from "../signIn/googleUser";
import { usePanelThemeSetting } from "../app/theme";
import type AssemblyBomRow from "./models/assemblyBomRow";
import type { OnshapeBomTable } from "./load/onshapeBom";
import buildAssemblyBomColumns from "./components/table/assemblyBomColumns";
import PublishBomModal, {
  type PublishBomFormValues,
  type PublishProgress,
} from "./components/dialogs/PublishBomModel";
import { describeAge, treeCacheKey, writeTreeCacheSoon } from "./load/treeCache";
import { needsAutoRefresh } from "./load/autoRefresh";
import { applyCardDrafts, syncCardDrafts } from "./rows/cardDrafts";
import { withOperation } from "../telemetry/telemetry";
import { buildOnshapeElementURL, keyOf, keyString, recordIdOf } from "./models/onshapeKeys";
import ConfirmModal from "./components/dialogs/ConfirmModal";
import ProgressBar from "./components/header/ProgressBar";
import { timeLeftSuffix } from "./publish/publishTree";
import { assemblyNameOf, loadSubtree, REFRESH_CONCURRENCY } from "./load/treeLoader";
import { documentMicroversionReader, readGeometryHash } from "./load/geometryHash";
import { createLimiter } from "./load/requestPool";
import BomToolbar from "./components/header/BomToolbar";
import BomHeader from "./components/header/BomHeader";
import { bomPageUrl, partPageUrl } from "./rows/websiteLinks";
import { useRowContextMenu } from "../../../shared/table/hooks/useRowContextMenu";
import RowMenu from "./components/table/RowMenu";
import PublishedElsewhereCover from "./components/dialogs/PublishedElsewhereCover";
import SelectionEditBar, { type BulkField } from "./components/table/SelectionEditBar";
import { drawingsApi, drawingSources, woFilesApi } from "./api/woFilesApi";
import { decideFiles, type PendingPartFiles } from "./publish/woFiles";
import { tWoFiles } from "../i18n/texts/woFiles";
import { suggestFix } from "./problems/problemFixes";
import { openExternal } from "../../../shared/util/misc/openExternal";
import { useServerStatus } from "./hooks/useServerStatus";
import { useOnshapeChangeWatch } from "./hooks/useOnshapeChangeWatch";
import { useEditHistory } from "./hooks/useEditHistory";
import ShortcutsHelp from "./components/dialogs/ShortcutsHelp";
import { SHORTCUTS } from "./hooks/shortcuts";
import {
  catalogNumberInName,
  changedFields,
  MATERIAL_IN_ONSHAPE_NOTE,
  materialEditedParts,
  isHiddenByStandardToggle,
  canPickPartType,
  isLockedRow,
  needsCatalogNumber,
  countMissingCatalogNumbers,
  retrackRow,
  isStandardRow,
  markBoughtInsides,
  withoutBoughtInsides,
} from "./rows/rowRules";
import { findWorkOrderProblems, TOP_ASSEMBLY_ID } from "./problems/workOrderProblems";
import { selectGridCell } from "./problems/problemNavigation";
import { usePersistentToggle } from "./hooks/usePersistentToggle";
import AssemblyTreeView from "../../../shared/tree/AssemblyTreeView";
import { treeInputFromRows } from "./rows/panelTree";
import { editedCatalogNumbers, mergeEdits, publishConflicts, takeOnshape, type EditConflict } from "./rows/mergeEdits";
import EditConflictsModal from "./components/dialogs/EditConflictsModal";
import PublishCheckingModal from "./components/dialogs/PublishCheckingModal";
import { showToast } from "../toasts/toastStore";
import { usePanelServerDown } from "../server/panelServerStatus";
import { setPanelActivity } from "../app/panelActivity";
import { getOnshapeUserName, resolveWvm, rootBomSummary, type LoadedTree } from "./load/onshapeSession";
import { runPublish } from "./publish/runPublish";
import { publishPart, PublishPartError } from "./publish/publishPart";
import { readyParts, withPublished } from "./publish/publishReadyParts";
import { createRunGate } from "../partStudio/runGate";
import ErrorLines from "../errors/ErrorLines";
import { describePanelError, errorLine, errorText } from "../errors/panelError";
import { loadTree as loadTreeInto, type LoadTreeOptions } from "./load/loadTree";
import { useBomShortcuts } from "./hooks/useBomShortcuts";
import { applyTableEdit } from "./rows/tableEdit";
import { usePartSizes } from "./hooks/usePartSizes";
import { usePublishShapes } from "./hooks/usePublishShapes";
import { buildPublishPreview, listPublishChanges, listPublishChecks, type SavedRecords } from "./publish/publishSummary";
import { useLanguage } from "../i18n/language";
import { counted } from "../i18n/texts";
import { tBom as t } from "../i18n/texts/bomPage";
import { tBomUi } from "../i18n/texts/bomComponents";
import { isBoughtRow } from "./rows/partType";


export default function BomPage() {
  const context = useOnshapeContext();
  const client = useOnshapeClient({ context });
  /** ENG / עבר: redraws in the new language; the memos that build text list it. */
  const lang = useLanguage();

  const [rows, setRows] = useState<AssemblyBomRow[]>([]);
  /**
   * The signed-in Onshape user: the default engineer for items not in the
   * database yet. Their empty engineer cells show it greyed, Publish BOM writes
   * it (the dialog's Default engineer) for them, and their empty engineer isn't
   * a problem while it's known. Items already saved keep the saved engineer,
   * even an empty one. Not put into the rows, so it isn't counted as an
   * unpublished change.
   */
  const [onshapeUserName, setOnshapeUserName] = useState("");
  useEffect(() => {
    let cancelled = false;
    getOnshapeUserName().then((name) => {
      setUpdatedBy(name || null); // the server records who saved (X-Updated-By, ApiService)
      if (!cancelled) setOnshapeUserName(name);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [rootBomDB, setRootBomDB] = useState<BomModel | null>(null);
  const [rootIsPublished, setRootIsPublished] = useState<boolean>(false);
  const [rootOnshapeBom, setRootOnshapeBom] = useState<OnshapeBomTable | null>(null);

  /** Tree-loading progress; null until the root BOM has been read. */
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  /** When the rows on screen come from the saved copy: when it was saved. */
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  /** When the tree on screen was read from Onshape (for "Loaded 5 min ago"). */
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  /** Our server's status dot (checked on open and before Publish). */
  const { status: serverStatus, check: checkServer } = useServerStatus();
  // The server is being updated / waking up (the banner): Publish is off until it's back.
  const { down: serverDown } = usePanelServerDown();
  const serverDownRef = useRef(serverDown);
  const wasDown = useRef(false);
  useEffect(() => {
    serverDownRef.current = serverDown;
    // Back: the header's server dot checks again.
    if (wasDown.current && !serverDown) checkServer();
    wasDown.current = !!serverDown;
  }, [serverDown, checkServer]);
  /** When the tree on screen was loaded from Onshape (kept when edits update the saved copy). Set by every load. */
  const treeSavedAtRef = useRef<number>(0);
  /** The tree on screen, for handlePublish when it isn't handed a freshly loaded one. */
  const currentTreeRef = useRef<LoadedTree>({ rows: [], rootBomDB: null, rootOnshapeBom: null });
  // Kept in step with the state after every render (handlers read it, not render).
  useLayoutEffect(() => {
    currentTreeRef.current = { rows, rootBomDB, rootOnshapeBom };
  });

  const [publishOpen, setPublishOpen] = useState(false);
  /**
   * Publish on a saved copy (or after Onshape changed): the dialog first
   * reloads from Onshape, keeping the edits ("Checking Onshape for
   * changes…"); its checks below start once that's done.
   */
  const [publishPreparing, setPublishPreparing] = useState(false);
  /**
   * Where Publish BOM is (the user's order): "checking" (Onshape read again,
   * edits kept), "conflicts" (only if there are clashes), "final" (the
   * database's catalog numbers and the parts' shapes), then "dialog", shown
   * once. Only meaningful while publishOpen.
   */
  const [publishStage, setPublishStage] = useState<"checking" | "conflicts" | "final" | "dialog">("checking");
  const publishReady = publishOpen && !publishPreparing && (publishStage === "final" || publishStage === "dialog");
  /** The dialog is still open (a refresh that finishes after it was closed doesn't reopen it). */
  const publishOpenRef = useRef(false);
  useEffect(() => {
    publishOpenRef.current = publishOpen;
  }, [publishOpen]);
  /** Progress of a running Publish / Update BOM; null when idle. */
  const [publishProgress, setPublishProgress] = useState<PublishProgress | null>(null);
  /**
   * Publish's phase: "upload" (files staged, nothing saved: can be stopped)
   * or "save" (records being saved: can't be stopped). null when not publishing.
   */
  const [publishPhase, setPublishPhase] = useState<"upload" | "save" | null>(null);
  /** "Stop publishing" was confirmed: no new step starts; the staged files go. */
  const publishStopRef = useRef(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  /**
   * Each loadTree call gets a number; a load is stale once a newer one starts
   * or this page goes away (the panel remounts it when the Onshape tab shows
   * another element). A stale load sends no more requests and leaves the
   * shared image versions and telemetry label alone: they belong to the
   * current page now.
   */
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Memoized on the ID strings: a new object every render made loadTree (and
  // its effect) change every render, reloading the tree endlessly.
  const { documentId, workspaceId, versionId, elementId } = context;
  const rootKey: OnshapeKey | null = useMemo(() => {
    const wvm = resolveWvm({ workspaceId, versionId });
    return documentId && wvm && elementId
      ? { documentID: documentId, wvmType: wvm.wvmType, wvmID: wvm.wvmID, elementID: elementId }
      : null;
  }, [documentId, workspaceId, versionId, elementId]);

  /** Shows `nextRows` and keeps the saved copy in step, so edits survive closing the panel. */
  const saveRows = useCallback(
    (nextRows: AssemblyBomRow[]) => {
      setRows(nextRows);
      currentTreeRef.current = { ...currentTreeRef.current, rows: nextRows };
      if (rootKey) {
        const { rootBomDB: savedRoot, rootOnshapeBom: onshapeRoot } = currentTreeRef.current;
        // Called on every edit/expand: written once edits pause.
        writeTreeCacheSoon(
          treeCacheKey(rootKey),
          { rows: nextRows, rootBomDB: savedRoot, rootBom: rootBomSummary(onshapeRoot) },
          treeSavedAtRef.current
        );
      }
    },
    [rootKey]
  );

  /** Undo / redo of table edits (Ctrl+Z / Ctrl+Y), until the next load or publish. */
  const currentRows = useCallback(() => currentTreeRef.current.rows, []);
  const history = useEditHistory(currentRows, saveRows);
  const { record: recordEdit, clear: clearHistory } = history;

  /**
   * The server keeps one BOM per assembly: when this one was already published
   * from another workspace / version of its document, the whole panel is
   * covered (PublishedElsewhereCover). Asked once per assembly; an older
   * server (no such route) changes nothing.
   */
  const [publishedElsewhere, setPublishedElsewhere] = useState<{ key: string; bom: BomModel } | null>(null);
  useEffect(() => {
    if (!rootKey) return;
    let cancelled = false;
    const asked = keyString(rootKey);
    getPublishedElsewhere(rootKey).then((answer) => {
      if (cancelled) return;
      setPublishedElsewhere(answer?.elsewhere && answer.bom ? { key: asked, bom: answer.bom } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [rootKey]);
  /** Only for the assembly it was asked about (the panel can switch to another one). */
  const elsewhereBom = publishedElsewhere && rootKey && publishedElsewhere.key === keyString(rootKey) ? publishedElsewhere.bom : null;
  const elsewhereUrl = elsewhereBom
    ? elsewhereBom.onshapeURL ||
      (elsewhereBom.onshapeID ? buildOnshapeElementURL(context.server, elsewhereBom.onshapeID) : null)
    : null;

  /** "Onshape changed since loaded": watched while a tree from Onshape is on screen and idle. */
  const { changed: onshapeChanged, restart: restartChangeWatch } = useOnshapeChangeWatch({
    rootKey,
    rows,
    active: !loading && !publishing && cachedAt === null && rows.length > 0,
  });

  /**
   * Loads the assembly tree from Onshape + the database and returns it (null
   * on failure). With `preferCache`, a saved copy is shown instead when there
   * is one, without contacting Onshape: opening an assembly doesn't reload it;
   * the Refresh button does.
   */
  const loadTree = useCallback(
    (options: LoadTreeOptions = {}): Promise<LoadedTree | null> =>
      loadTreeInto(options, {
        loadSeqRef,
        mountedRef,
        treeSavedAtRef,
        rootKey,
        server: context.server,
        restartChangeWatch,
        clearHistory,
        setCachedAt,
        setError,
        setLoadProgress,
        setLoadedAt,
        setLoading,
        setPublishError,
        setRootBomDB,
        setRootIsPublished,
        setRootOnshapeBom,
        setRows,
      }),
    [rootKey, context.server, restartChangeWatch, clearHistory]
  );

  // Opening an assembly: show its saved copy if there is one; otherwise load it.
  useEffect(() => {
    if (rootKey) {
      // Loading is syncing with Onshape and the database: its loading state is set right away.
      // eslint-disable-next-line react/set-state-in-effect
      loadTree({ preferCache: true });
    }
  }, [rootKey, loadTree]);

  /**
   * Work-order readiness: what would stop "Create work order" on the website
   * for each part (same rules as CreatingWO), by row ID then column.
   */
  /** The top assembly's name and catalog number (Onshape first; a name that is a number fills an empty one). */
  /** Tree mode: the assembly tree diagram instead of the table (remembered in this browser). */
  const [treeMode, setTreeMode] = usePersistentToggle("treeMode");
  /** AutoCATNUM's number for a top assembly without one (Apply): used until Publish writes it to Onshape, or the next load. */
  const [topNumberDraft, setTopNumberDraft] = useState("");
  useEffect(() => setTopNumberDraft(""), [rootOnshapeBom]);
  const topAssembly = useMemo(() => {
    const name = assemblyNameOf(rootOnshapeBom) || rootBomDB?.name || t("assembly");
    const number = rootOnshapeBom?.partNumber || rootBomDB?.catalogNumber || topNumberDraft || catalogNumberInName(name) || "";
    return { name, number };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
  }, [rootOnshapeBom, rootBomDB, topNumberDraft, lang]);

  /**
   * The rows checked and published: a bought sub-assembly's insides are shown
   * under it but it is one item (withoutBoughtInsides). The table shows them
   * locked and greyed (tableRows).
   */
  const madeRows = useMemo(() => withoutBoughtInsides(rows), [rows]);
  const tableRows = useMemo(() => markBoughtInsides(rows), [rows]);

  /**
   * Mirrored copies of bought parts (rows/mirrorCopies.ts): the team's answers
   * for this top assembly (null while unknown, or when the server can't say:
   * then nothing is asked or merged). The panel has no configuration for the
   * top assembly, so its config tag is "".
   */
  const mirrorAssembly: MirrorAssembly | null = useMemo(
    () => (rootKey ? { documentID: rootKey.documentID, elementID: rootKey.elementID, config: "" } : null),
    [rootKey]
  );
  const [mirrorAnswers, setMirrorAnswers] = useState<{ key: string; answers: MirrorAnswer[] } | null>(null);
  /** The assembly whose answers couldn't be loaded (a banner, the user's rule, 2026-12-13: unknown is shown). */
  const [mirrorAnswersFailed, setMirrorAnswersFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!mirrorAssembly) return;
    let cancelled = false;
    const key = `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}`;
    getMirrorAnswers(mirrorAssembly).then((answers) => {
      if (cancelled) return;
      setMirrorAnswers(answers ? { key, answers } : null);
      setMirrorAnswersFailed(answers ? null : key);
    });
    return () => {
      cancelled = true;
    };
  }, [mirrorAssembly]);
  const answersHere =
    mirrorAnswers && mirrorAssembly && mirrorAnswers.key === `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}` ? mirrorAnswers.answers : null;
  /**
   * Shapes of parts with a bought part's plain name (no Mirrored marker): they
   * pair only when the shapes are the same (mirrorCopies.ts; the user's rule,
   * 2026-12-13). Read from Onshape once per load of the tree, each part once;
   * "" when it can't be read (no question). Until read: no question.
   */
  const [mirrorShapes, setMirrorShapes] = useState<{ at: number | null; shapes: MirrorShapes }>({ at: null, shapes: new Map() });
  const shapeReadsRef = useRef<{ at: number | null; started: Set<string> }>({ at: null, started: new Set() });
  useEffect(() => {
    if (loading || !answersHere) return;
    if (shapeReadsRef.current.at !== loadedAt) shapeReadsRef.current = { at: loadedAt, started: new Set() };
    const reads = shapeReadsRef.current;
    const toRead = mirrorShapeRows(rows).filter((r) => !reads.started.has(r.id));
    if (toRead.length === 0) return;
    for (const r of toRead) reads.started.add(r.id);
    // A newer load of the tree stops the reads not started yet, and drops the rest.
    const stale = () => shapeReadsRef.current !== reads;
    const limit = createLimiter(REFRESH_CONCURRENCY, stale);
    const at = documentMicroversionReader();
    void Promise.all(
      toRead.map((r) =>
        limit(() => readGeometryHash(r, at)).then(
          (hash): [string, string] => [r.id, hash],
          (): [string, string] => [r.id, ""]
        )
      )
    ).then((read) => {
      if (stale()) return;
      setMirrorShapes((prev) => ({ at: loadedAt, shapes: new Map([...(prev.at === loadedAt ? prev.shapes : []), ...read]) }));
    });
  }, [rows, loading, loadedAt, answersHere]);
  const shapesHere = useMemo<MirrorShapes>(() => (mirrorShapes.at === loadedAt ? mirrorShapes.shapes : new Map()), [mirrorShapes, loadedAt]);
  const mirrorCandidates = useMemo(
    () => (answersHere ? findMirrorCandidates(rows, answersHere, shapesHere) : []),
    [rows, answersHere, shapesHere]
  );
  /** The answers couldn't be loaded, and the tree has mirrored copies: they weren't checked. */
  const mirrorAnswersUnknown = useMemo(
    () =>
      !!mirrorAssembly &&
      mirrorAnswersFailed === `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}` &&
      rows.some((r) => hasMirrorMarker(r.name)),
    [mirrorAssembly, mirrorAnswersFailed, rows]
  );
  /**
   * Not answered yet (Later and Skip included): a problem until Merge or Keep
   * separate is answered (the user's rule, 2026-12-13: what isn't clear is a problem).
   */
  const mirrorPendingIds = useMemo(() => new Set([...unansweredMirrorRows(mirrorCandidates)].map((r) => r.id)), [mirrorCandidates]);
  const workOrderProblems = useMemo(
    () => findWorkOrderProblems(madeRows, topAssembly, onshapeUserName, undefined, mirrorPendingIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
    [madeRows, topAssembly, onshapeUserName, mirrorPendingIds, lang]
  );
  const topProblem = workOrderProblems.get(TOP_ASSEMBLY_ID)?.get("catalogNumber");
  /** AutoCATNUM (DEMO)'s numbers for the catalog-number problems (numberSuggestions.ts): worked out here, nothing sent. */
  const numberSuggestions = useMemo(
    () => suggestTreeNumbers(madeRows, topAssembly, catalogProblemIds(workOrderProblems)),
    [madeRows, topAssembly, workOrderProblems]
  );
  const problemCount = useMemo(
    () => Array.from(workOrderProblems.values()).reduce((n, byField) => n + byField.size, 0),
    [workOrderProblems]
  );
  // Tree mode's diagram: the rows as loaded from Onshape, with edits not published yet, and their problems.
  const treeInput = useMemo(
    () =>
      treeMode
        ? treeInputFromRows(rows, {
            name: topAssembly.name,
            catalogNumber: topAssembly.number,
            imageSrc: rootKey ? getOnshapeThumbnailSrc(rootKey) : "",
          }, workOrderProblems)
        : null,
    [treeMode, rows, topAssembly, rootKey, workOrderProblems]
  );

  /** Light / dark (theme.ts), switched by the header's theme button like the website's. */
  const theme = usePanelThemeSetting();
  /** "Show size": the Size column, filled from Onshape (remembered in this browser). */
  const [showSize, setShowSize] = usePersistentToggle("showSize");

  /** Sub-assemblies whose insides are being loaded after their standard mark was removed. */
  const [subtreeLoads, setSubtreeLoads] = useState(0);

  usePartSizes({ showSize, rows, loading, publishing, saveRows, currentRows });

  /**
   * The yeses are applied to the rows themselves (like Combine), once a load
   * is done: the table saves back the rows it shows, so a merge only on screen
   * would end up in them anyway. After it, the mirrored rows are gone, so this
   * runs once per load. Not an undo step.
   */
  useEffect(() => {
    if (loading || publishing || subtreeLoads > 0) return;
    if (!mirrorCandidates.some((c) => c.same === true)) return;
    // Applying answers from the server to the rows on screen.
    // eslint-disable-next-line react/set-state-in-effect
    saveRows(applyMirrorAnswers(rows, mirrorCandidates, retrackRow));
  }, [mirrorCandidates, rows, loading, publishing, subtreeLoads, saveRows]);

  /** Questions put off with Later: asked again on the next load. */
  const [mirrorLater, setMirrorLater] = useState<ReadonlySet<string>>(new Set());
  /** Questions in this load, for "1 of 7" (grows when more rows load). */
  const [mirrorSeen, setMirrorSeen] = useState<ReadonlySet<string>>(new Set());
  const [mirrorSaving, setMirrorSaving] = useState(false);
  const [mirrorSaved, setMirrorSaved] = useState(false);
  useEffect(() => {
    if (!loading) return;
    // A new load asks again.
    // eslint-disable-next-line react/set-state-in-effect
    setMirrorLater(new Set());
    setMirrorSeen(new Set());
    setMirrorSkipped([]);
    setMirrorSaved(false);
  }, [loading]);
  /** Skip: questions moved behind the others (this load). Undo: the question taken back, shown first. */
  const [mirrorSkipped, setMirrorSkipped] = useState<readonly string[]>([]);
  const [mirrorFocus, setMirrorFocus] = useState<string | null>(null);
  const mirrorQuestions = useMemo(
    () =>
      loading
        ? []
        : orderMirrorQuestions(
            openMirrorQuestions(mirrorCandidates).filter((c) => !mirrorLater.has(mirrorQuestionKey(c))),
            mirrorSkipped,
            mirrorFocus
          ),
    [mirrorCandidates, mirrorLater, mirrorSkipped, mirrorFocus, loading]
  );

  /**
   * Finding the question's rows (the user's request, 2026-12-13): each side
   * names where it is (the row number shown in the table, its assembly), a
   * click on a side shows its rows in the table or the tree, and the shown
   * question's rows are tagged "copy" / "original" in the table.
   */
  const tableApiRef = useRef<TableApi | null>(null);
  const [rowNumbers, setRowNumbers] = useState<ReadonlyMap<string, number>>(new Map());
  const [treeFocus, setTreeFocus] = useState<{ id: string; n: number } | undefined>(undefined);
  const rowsById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const mirrorPlaceOf = useCallback(
    (row: AssemblyBomRow): MirrorPlace => ({
      row: rowNumbers.get(row.id),
      parent: String((row.parentId ? rowsById.get(row.parentId)?.name : undefined) ?? topAssembly.name ?? "").trim(),
    }),
    [rowNumbers, rowsById, topAssembly]
  );
  const mirrorShown = mirrorQuestions[0];
  const mirrorRowMark = useMemo(() => {
    if (!mirrorShown) return undefined;
    const copies = new Set(mirrorShown.mirrored.map((r) => r.id));
    const original = mirrorShown.original.id;
    return (row: AssemblyBomRow) =>
      copies.has(row.id)
        ? { kind: "copy", tag: tBomUi("mirrorTagCopy") }
        : row.id === original
          ? { kind: "original", tag: tBomUi("mirrorTagOriginal") }
          : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the tags are in the picked language
  }, [mirrorShown, lang]);
  const skipMirror = useCallback((question: MirrorCandidate) => {
    const key = mirrorQuestionKey(question);
    setMirrorSaved(false);
    setMirrorFocus((focus) => (focus === key ? null : focus));
    setMirrorSkipped((skipped) => [...skipped.filter((k) => k !== key), key]);
  }, []);
  useEffect(() => {
    if (mirrorQuestions.every((c) => mirrorSeen.has(mirrorQuestionKey(c)))) return;
    // eslint-disable-next-line react/set-state-in-effect
    setMirrorSeen((seen) => new Set([...seen, ...mirrorQuestions.map(mirrorQuestionKey)]));
  }, [mirrorQuestions, mirrorSeen]);
  const mirrorTotal = Math.max(mirrorSeen.size - mirrorLater.size, mirrorQuestions.length);

  const answerMirror = useCallback(
    (question: MirrorCandidate, same: boolean) => {
      if (!mirrorAssembly) return;
      const answer: MirrorAnswer = { kind: question.kind, mirrored: question.mirroredKey, original: question.originalKey, same, at: new Date().toISOString() };
      setMirrorSaving(true);
      setMirrorAnswer(mirrorAssembly, answer, onshapeUserName || undefined).then(
        () => {
          setMirrorSaving(false);
          setMirrorSaved(true);
          const key = `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}`;
          const same = (a: MirrorAnswer) => a.kind === answer.kind && a.mirrored === answer.mirrored && a.original === answer.original;
          setMirrorAnswers((prev) => ({ key, answers: [...(prev && prev.key === key ? prev.answers.filter((a) => !same(a)) : []), answer] }));
        },
        (err) => {
          setMirrorSaving(false);
          console.warn("[bom] mirror answer failed:", err);
          showToast(errorLine(tBomUi("mirrorSaveFailed"), describePanelError(err, "Mirror answer")));
        }
      );
    },
    [mirrorAssembly, onshapeUserName]
  );
  /**
   * The names each question was asked with, as seen in this assembly's tree
   * (kept after a Yes merges the copy away), for "Undo…".
   */
  const [mirrorNames, setMirrorNames] = useState<ReadonlyMap<string, MirrorAnswerNames>>(new Map());
  useEffect(() => {
    const fresh = mirrorCandidates.filter((c) => !mirrorNames.has(mirrorQuestionKey(c)));
    if (fresh.length === 0) return;
    // Names as they were asked, before an answer merges the rows.
    // eslint-disable-next-line react/set-state-in-effect
    setMirrorNames((prev) => {
      const next = new Map(prev);
      for (const c of fresh) {
        next.set(mirrorQuestionKey(c), { mirrored: c.mirrored.map(mirrorItemName), original: mirrorItemName(c.original) });
      }
      return next;
    });
  }, [mirrorCandidates, mirrorNames]);

  const laterMirror = useCallback((question: MirrorCandidate) => {
    setMirrorSaved(false);
    setMirrorLater((later) => new Set([...later, mirrorQuestionKey(question)]));
  }, []);

  /**
   * Table edits stay in this browser until Publish BOM: cells that differ
   * from the database (or, for items not saved yet, from what was loaded) are
   * marked, and kept in the saved copy of the tree so they survive closing the
   * panel. A Refresh BOM discards them. Nothing is written to Onshape or the
   * database here.
   */
  const handleTableEdit = useCallback(
    (newData: AssemblyBomRow[]) => {
      const editsLocked = loading || publishing || subtreeLoads > 0;
      const { nextRows, edited, blocked, unmarkedNow } = applyTableEdit(rows, newData, editsLocked);
      if (blocked && editsLocked) {
        client.showMessageBubble(t("editWait"));
      }

      if (edited) recordEdit(rows);
      saveRows(nextRows);
      // A cell edited or reverted here: the Part Studio draft gives that field up (cardDrafts.ts).
      if (edited) {
        const before = new Set(rows);
        syncCardDrafts(nextRows.filter((r) => !before.has(r)));
      }
      // The material lives in the Onshape model too: changing it here doesn't change the model.
      if (materialEditedParts(rows, nextRows).length > 0) showToast(`⚠ ${MATERIAL_IN_ONSHAPE_NOTE}`);

      // Unmarked: its insides weren't loaded while it was marked - load them now.
      for (const row of unmarkedNow) {
        if (nextRows.some((r) => r.parentId === row.id)) continue;
        setSubtreeLoads((n) => n + 1);
        void loadSubtree(row, nextRows, {
          server: context.server,
          rootKey,
          rootBomDB: currentTreeRef.current.rootBomDB,
          isCancelled: () => !mountedRef.current,
        })
          .then((children) => {
            if (!mountedRef.current) return; // panel closed: don't touch the saved copy
            const current = currentTreeRef.current.rows;
            // Still unmarked (and still there)? Then add its insides.
            if (!current.some((r) => r.id === row.id && !isBoughtRow(r))) return;
            // Already has them (e.g. a Refresh reloaded the tree meanwhile):
            // adding them again would duplicate the rows.
            if (current.some((r) => r.parentId === row.id)) return;
            saveRows([...current, ...children]);
          })
          .catch((err: any) => {
            if (!mountedRef.current) return;
            client.showMessageBubble(t("subtreeFailed", { name: row.name, error: String(err?.message || err) }));
          })
          .finally(() => setSubtreeLoads((n) => n - 1));
      }
    },
    [rows, client, loading, publishing, subtreeLoads, saveRows, context.server, rootKey, recordEdit]
  );

  /**
   * Catalog numbers used by several items of the tree (sameParts.ts): the
   * same name = the same part, which the user can combine here; different
   * names = a mistake, flagged as a problem, combined only if the user says
   * so. Listed above the table and again in the Publish dialog.
   */
  const sameNumberGroups = useMemo(() => findSameNumberGroups(madeRows), [madeRows]);

  /** "Combine": the parts with these catalog numbers become one part (copyRows.ts). An edit, saved on Publish BOM. */
  const combineGroups = useCallback(
    (keys: string[]) => {
      if (loading || publishing || subtreeLoads > 0) {
        client.showMessageBubble(t("combineWait"));
        return;
      }
      recordEdit(rows);
      saveRows(combineSameNumber(rows, new Set(keys), retrackRow));
    },
    [rows, loading, publishing, subtreeLoads, client, saveRows, recordEdit]
  );

  /** Search box: rows whose name or catalog number contain the text. */
  const [search, setSearch] = useState("");
  /** "N problems" button: show only parts that would stop a work order. */
  const [problemsOnly, setProblemsOnly] = useState(false);
  /** Publish's "Show them": only the made items without a catalog number (the problems button clears it). */
  const [showMissingNumbers, setMissingNumbersOnly] = useState(false);
  /** Made items without a catalog number (each item once): Publish waits for them. */
  const missingCatalogNumbers = useMemo(() => countMissingCatalogNumbers(madeRows), [madeRows]);
  // Once the last one is filled in, everything shows again.
  const missingNumbersOnly = showMissingNumbers && missingCatalogNumbers > 0;
  const searchFilter = useMemo(() => {
    const showProblems = problemsOnly && problemCount > 0;
    if (!search.trim() && !showProblems && !missingNumbersOnly) return undefined;
    return (row: AssemblyBomRow) =>
      (!showProblems || workOrderProblems.has(row.id)) &&
      (!missingNumbersOnly || needsCatalogNumber(row)) &&
      matchesSearch(row, search);
  }, [search, problemsOnly, problemCount, workOrderProblems, missingNumbersOnly]);
  /** Publish's "Show them": closes the dialog, shows only those items and selects the first one's catalog number. */
  const showMissingCatalogNumbers = useCallback(() => {
    setPublishOpen(false);
    setProblemsOnly(false);
    setMissingNumbersOnly(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const page = document.querySelector(".assembly-bom-page") ?? document;
        const cell =
          page.querySelector<HTMLElement>('td.cell-problem[data-col-key="catalogNumber"]') ??
          page.querySelector<HTMLElement>('td[data-col-key="catalogNumber"]');
        if (!cell) return;
        cell.scrollIntoView({ block: "center", inline: "nearest" });
        // Selected in the grid, as a click would: typing then fills in the number.
        selectGridCell(cell);
      })
    );
  }, []);
  const searchMatchCount = useMemo(() => (searchFilter ? rows.filter(searchFilter).length : 0), [rows, searchFilter]);

  /**
   * Publish preview: counts what Publish BOM will do with the tree on screen.
   * Same item rules as handlePublish (a part used in several places once;
   * Standard Content gets no STL / Parasolid).
   */
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
  const publishPreview = useMemo(() => (publishOpen ? buildPublishPreview(madeRows, rootIsPublished) : null), [publishOpen, madeRows, rootIsPublished, lang]);

  /** Parts' shapes read when the Publish dialog opens (usePublishShapes.ts). */
  const { publishShapes, setPublishShapes, shapesProgress } = usePublishShapes(publishReady, currentRows);

  /** Every edited cell of the items Publish will save, for the dialog's "Changes" list. */
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
  const publishChanges = useMemo(() => (publishOpen ? listPublishChanges(madeRows, publishShapes) : []), [publishOpen, madeRows, publishShapes, lang]);

  /** "Hide standard items" / "Hide standard assemblies" (remembered in this browser). */
  const [hideStandardParts, setHideStandardParts] = usePersistentToggle("hideStandardParts");
  const [hideStandardAssemblies, setHideStandardAssemblies] = usePersistentToggle("hideStandardAssemblies");
  const hideRow = useMemo(() => {
    if (!hideStandardParts && !hideStandardAssemblies) return undefined;
    // A bought sub-assembly's insides go with it.
    return (row: AssemblyBomRow) =>
      (hideStandardAssemblies && !!row.insideBought) ||
      (row.isAssembly ? hideStandardAssemblies && isBoughtRow(row) : hideStandardParts && isHiddenByStandardToggle(row));
  }, [hideStandardParts, hideStandardAssemblies]);
  const standardPartCount = useMemo(() => rows.filter((r) => !r.isAssembly && isHiddenByStandardToggle(r)).length, [rows]);
  const standardAssemblyCount = useMemo(() => rows.filter((r) => r.isAssembly && isBoughtRow(r)).length, [rows]);

  /**
   * A click on a side of the mirrored-copy question: shows its rows. In the
   * table, what hides the first one is turned off first (the user's choice,
   * 2026-12-13): the search, "problems only" / "Show them", "Hide standard
   * parts" / "assemblies" (for it or an assembly above it), and nothing else;
   * the reveal waits for the table to show it (pendingReveal). The tree turns
   * its own "Hide standard items" off (AssemblyTreeView focus).
   */
  const [pendingReveal, setPendingReveal] = useState<string[] | null>(null);

  /**
   * AutoCATNUM (DEMO), the code's NumNum (automatic catalog numbers; numnum/):
   * every signed-in team member (canUseNumNum, the user's rule, 2026-12-22).
   * Apply makes the numbers normal edits (Undo, Revert), saved on Publish BOM.
   */
  const numNumAllowed = canUseNumNum(useGoogleUser());
  const [numNumOpen, setNumNumOpen] = useState(false);
  const applyNumNum = useCallback(
    (numbers: Map<string, string>, topNumber?: string) => {
      setNumNumOpen(false);
      if (topNumber) setTopNumberDraft(topNumber);
      if (numbers.size === 0) return;
      handleTableEdit(withCatalogNumbers(rows, numbers));
      showToast(numbers.size === 1 ? tNumNum("appliedOne") : tNumNum("appliedMany", { n: numbers.size }));
    },
    [rows, handleTableEdit]
  );
  const showMirrorRows = useCallback(
    (shown: AssemblyBomRow[]) => {
      const ids = [...new Set(shown.map((r) => r.id))];
      if (ids.length === 0) return;
      if (treeMode) {
        setTreeFocus((f) => ({ id: ids[0], n: (f?.n ?? 0) + 1 }));
        return;
      }
      const row = rowsById.get(ids[0]) ?? shown[0];
      const above: AssemblyBomRow[] = [];
      for (let p = row.parentId ? rowsById.get(row.parentId) : undefined; p && !above.includes(p); p = p.parentId ? rowsById.get(p.parentId) : undefined) above.push(p);
      const hiding = filtersHiding(row, above, {
        search,
        problemsOnly: problemsOnly && problemCount > 0,
        hasProblem: workOrderProblems.has(row.id),
        missingNumbersOnly,
        hideStandardParts,
        hideStandardAssemblies,
      });
      if (hiding.has("search")) setSearch("");
      if (hiding.has("problemsOnly")) setProblemsOnly(false);
      if (hiding.has("missingNumbersOnly")) setMissingNumbersOnly(false);
      if (hiding.has("hideStandardParts")) setHideStandardParts(false);
      if (hiding.has("hideStandardAssemblies")) setHideStandardAssemblies(false);
      setPendingReveal(ids);
    },
    [
      treeMode,
      rowsById,
      search,
      problemsOnly,
      problemCount,
      workOrderProblems,
      missingNumbersOnly,
      hideStandardAssemblies,
      hideStandardParts,
      setHideStandardAssemblies,
      setHideStandardParts,
    ]
  );
  // After the render that turned the filters off: the table has the rows, so the reveal finds them.
  useEffect(() => {
    if (!pendingReveal) return;
    tableApiRef.current?.reveal(pendingReveal, { flash: true });
    // eslint-disable-next-line react/set-state-in-effect
    setPendingReveal(null);
  }, [pendingReveal]);

  /**
   * Puts edited rows back to their saved values (or, for items not saved yet,
   * what was loaded): the rows with these IDs, or every edited row. Goes
   * through the normal edit, so it can be undone and a standard mark's
   * insides come back.
   */
  const revertRows = useCallback(
    (ids: ReadonlySet<string> | null) => {
      const next = rows.map((r) =>
        !r.modified?.length || (ids && !ids.has(r.id)) ? r : ({ ...r, ...(r.baseline ?? r.loaded ?? {}) } as AssemblyBomRow)
      );
      handleTableEdit(next);
    },
    [rows, handleTableEdit]
  );
  const revertRow = useCallback((row: AssemblyBomRow) => revertRows(new Set([row.id])), [revertRows]);

  /**
   * Right-click on a row: 💡 a suggested fix for the clicked red cell
   * (problemFixes.ts, an ordinary undoable edit), "Open on the website" for
   * items in the database, and "Copy Onshape link". Shift+right-click keeps
   * the browser's own menu (copy / paste in a cell).
   */
  const { menu: rowMenu, openFor: openRowMenu, close: closeRowMenu } = useRowContextMenu<AssemblyBomRow>();
  const [rowMenuField, setRowMenuField] = useState<string | null>(null);
  const onTableContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const target = e.target as HTMLElement;
      if (e.shiftKey || !target.closest("tr[data-row-id]")) return; // header, or the browser's menu
      setRowMenuField(target.closest("td")?.dataset.colKey ?? null);
      const byId = new Map(rows.map((r) => [r.id, r]));
      openRowMenu(e, (tr) => byId.get((tr as HTMLElement).dataset.rowId ?? ""));
    },
    [rows, openRowMenu]
  );
  /** Rows covered by the table's cell selection (the "N rows selected" bar shows for 2 or more). */
  const [selectedRows, setSelectedRows] = useState<AssemblyBomRow[]>([]);
  const selectedEditable = useMemo(() => selectedRows.filter((r) => !isLockedRow(r)), [selectedRows]);
  const selectedTypePickable = useMemo(() => selectedRows.filter(canPickPartType), [selectedRows]);
  /** Sets one cell on every selected row it applies to (a normal edit: Ctrl+Z undoes it). */
  const setOnSelected = useCallback(
    (field: BulkField, value: string | boolean) => {
      const partsOnly = field !== "engineer" && field !== "partType"; // material and files are for parts
      // The Part type can be picked on bought (locked) rows too.
      const candidates = field === "partType" ? selectedTypePickable : selectedEditable;
      const ids = new Set(candidates.filter((r) => !partsOnly || !r.isAssembly).map((r) => r.id));
      if (ids.size === 0) return;
      handleTableEdit(rows.map((r) => (ids.has(r.id) ? ({ ...r, [field]: value } as AssemblyBomRow) : r)));
    },
    [selectedEditable, selectedTypePickable, rows, handleTableEdit]
  );

  /** Puts `value` in the `field` cell of every use of the item (a normal edit). */
  const applyFix = useCallback(
    (row: AssemblyBomRow, field: string, value: string) => {
      handleTableEdit(rows.map((r) => (r.id === row.id ? ({ ...r, [field]: value } as AssemblyBomRow) : r)));
    },
    [rows, handleTableEdit]
  );
  /** The right-clicked cell's problem, and the fix offered for it. */
  const rowMenuProblem = rowMenu && rowMenuField ? workOrderProblems.get(rowMenu.row.id)?.get(rowMenuField) : undefined;
  const rowMenuFix = useMemo(
    () => (rowMenu && rowMenuField && rowMenuProblem ? suggestFix(rowMenu.row, rowMenuField, rows, onshapeUserName) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
    [rowMenu, rowMenuField, rowMenuProblem, rows, onshapeUserName, lang]
  );
  const applyRowMenuFix = useCallback(() => {
    if (rowMenu && rowMenuFix) applyFix(rowMenu.row, rowMenuFix.field, rowMenuFix.value);
  }, [rowMenu, rowMenuFix, applyFix]);
  /** Copies `text`, then says so (`copied`) or that it couldn't (`failed`). */
  const copyText = useCallback(
    (text: string, copied: string, failed: string) => {
      navigator.clipboard.writeText(text).then(
        () => client.showMessageBubble(copied),
        () => client.showMessageBubble(failed)
      );
    },
    [client]
  );

  /** A mirrored copy and its original share their Part type: the names each one also changes (the cell's hover note). */
  const mirrorPartnerNameMap = useMemo(() => mirrorPartnerNames(rows), [rows]);
  // Rebuilt when the problems change (after edits): cheap, the table only
  // re-reads its column list.
  const columns = useMemo(
    () =>
      buildAssemblyBomColumns(
        (row, key) => {
          const problem = workOrderProblems.get(row.id)?.get(key);
          const number = key === "catalogNumber" && problem ? numberSuggestions.get(row.id) : undefined;
          // The suggestion under the problem, with AutoCATNUM's demo note ("Use it": the row menu, the bar).
          return number ? `${problem}\n${tNumNum("suggests", { number })}\n${tNumNum("demoHint")}` : problem;
        },
        onshapeUserName,
        showSize,
        // Only called on a click, not while rendering (it reads refs then).
        // eslint-disable-next-line react/refs
        revertRow,
        (row) => mirrorPartnerNameMap.get(row.id)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
    [workOrderProblems, numberSuggestions, onshapeUserName, showSize, revertRow, mirrorPartnerNameMap, lang]
  );
  /** Items with edits (each counted once, wherever it's used). */
  const editedItemCount = useMemo(() => new Set(rows.filter((r) => r.modified?.length).map((r) => r.id)).size, [rows]);
  const [confirmRevertAll, setConfirmRevertAll] = useState(false);
  /** "Revert all": asks first when more than 5 items were edited. */
  const onRevertAll = useCallback(() => {
    if (editedItemCount > 5) setConfirmRevertAll(true);
    else revertRows(null);
  }, [editedItemCount, revertRows]);

  /** Expand all / Collapse all (kept in the saved copy like any other expand). */
  const setAllExpanded = useCallback(
    (expanded: boolean) => handleTableEdit(rows.map((r) => (r.isExpanded === expanded ? r : { ...r, isExpanded: expanded }))),
    [rows, handleTableEdit]
  );

  /** Publish BOM (runPublish.ts). */
  const handlePublish = useCallback(
    async (values: PublishBomFormValues) =>
      withOperation("Publish BOM", () =>
        runPublish(values, {
          currentTreeRef,
          treeSavedAtRef,
          publishStopRef,
          rootKey,
          server: context.server,
          client,
          restartChangeWatch,
          clearHistory,
          setPublishing,
          setPublishError,
          setPublishPhase,
          setPublishProgress,
          setPublishOpen,
          setConfirmStop,
          setRows,
          setRootBomDB,
          setRootIsPublished,
          setRootOnshapeBom,
          // #40: Serv's routes. Drawings stop for the session when the extension can't export them (drawings.ts).
          woFiles: woFilesApi,
          askFileStates: (pending, bomID) => new Promise<void>((resolve) => setFileStatesAsk({ pending, bomID, resolve, notice: null })),
          drawings: { api: drawingsApi, sources: drawingSources },
        })
      ),
    [rootKey, client, context.server, restartChangeWatch, clearHistory]
  );
  /** The required last step of Publish (#40): its parts, and what finishes the publish once their answers are saved. */
  const [fileStatesAsk, setFileStatesAsk] = useState<{ pending: PendingPartFiles[]; bomID: string; resolve: () => void; notice: string | null } | null>(
    null
  );

  /**
   * Every saved part and assembly, read once each time the Publish dialog
   * opens: catalog numbers already used outside this tree. A failure is shown
   * as a note and doesn't hold Publish up.
   */
  const [savedRecords, setSavedRecords] = useState<SavedRecords | "failed" | null>(null);
  useEffect(() => {
    if (!publishReady) return;
    let cancelled = false;
    getAllRecords().then(
      (records) => !cancelled && setSavedRecords(records),
      () => !cancelled && setSavedRecords("failed")
    );
    return () => {
      cancelled = true;
    };
  }, [publishReady]);

  // The last checks are in: the Publish dialog, once.
  const publishChecksDone = publishStage === "final" && savedRecords !== null && publishShapes !== null;
  if (publishOpen && publishChecksDone) setPublishStage("dialog");

  /** What the Publish dialog asks about: catalog numbers shared in this tree, and ones already used in the database. */
  const publishChecks = useMemo(
    () => (publishOpen ? listPublishChecks(sameNumberGroups, savedRecords, madeRows, rootBomDB) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
    [publishOpen, sameNumberGroups, savedRecords, madeRows, rootBomDB, lang]
  );

  /**
   * "Publish ready parts" (publishReadyParts.ts): the parts with something to
   * publish and nothing to check, once the dialog's checks are in (not when
   * the database couldn't be checked: then nothing counts as checked).
   */
  const readyPartsPlan = useMemo(
    () =>
      publishOpen && savedRecords && savedRecords !== "failed" && publishShapes !== null
        ? readyParts(madeRows, { groups: sameNumberGroups, savedRecords, rootBomDB, problems: workOrderProblems, shapes: publishShapes })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts built here are in the picked language
    [publishOpen, savedRecords, publishShapes, madeRows, sameNumberGroups, rootBomDB, workOrderProblems, lang]
  );
  /** The ready-parts run's progress line, while it runs. */
  const [readyStatus, setReadyStatus] = useState<string | null>(null);
  /** One run at a time, even before `publishing` re-renders (a double click). */
  const [readyGate] = useState(createRunGate);

  /** Publishes the ready parts one after another, each as the Part Studio's Publish; no assembly is saved. */
  const publishReadyParts = () =>
    readyGate.run(async () => {
      const parts = readyPartsPlan?.ready ?? [];
      if (parts.length === 0 || publishing) return;
      setPublishing(true);
      setPublishError(null);
      const failed: string[] = [];
      const notes: string[] = [];
      let ok = 0;
      await withOperation("Publish ready parts", async () => {
        for (const [i, part] of parts.entries()) {
          // The row as it is now (edits are locked while this runs).
          const row = currentTreeRef.current.rows.find((r) => r.id === part.id) ?? part;
          setReadyStatus(t("readyStep", { i: i + 1, n: parts.length, name: row.name }));
          try {
            const result = await publishPart(row, {
              server: context.server,
              defaultEngineer: onshapeUserName,
              fromBom: true,
              onStep: (step) => setReadyStatus(t("readyStepDoing", { i: i + 1, n: parts.length, name: row.name, step: `${step.charAt(0).toLowerCase()}${step.slice(1)}` })),
            });
            saveRows(currentTreeRef.current.rows.map((use) => (use.id === row.id ? withPublished(use, row, result.row) : use)));
            ok++;
            if (result.problems.length > 0) notes.push(t("readyNotSaved", { name: row.name, problem: result.problems[0] }));
          } catch (err) {
            failed.push(
              `"${row.name}": ${err instanceof PublishPartError ? err.message : errorLine(t("publishFailed"), describePanelError(err, "Publish ready parts", String(row.catalogNumber || row.name || "")))}`
            );
          }
        }
      }).catch(() => {});
      setReadyStatus(null);
      setPublishing(false);
      if (ok > 0) clearHistory(); // what's published can't be undone here
      if (failed.length > 0) {
        console.warn("[publish ready parts] failed:", failed, notes);
        // Shown inside the dialog, which stays open.
        setPublishError(t("readyFailed", { ok, total: parts.length, failed: failed.length, first: failed[0] }) + (failed.length > 1 ? t("othersInConsole") : ""));
        return;
      }
      setPublishOpen(false);
      showToast(ok === 1 ? t("readyDoneOne") : t("readyDoneMany", { n: ok }));
      if (notes.length > 0) showToast(t("readyNotes", { note: notes[0] }));
    });

  /** Publish from the dialog: the parts it said it would combine are combined first, then everything is published. */
  const handlePublishWithChecks = useCallback(
    (values: PublishBomFormValues) => {
      if (serverDownRef.current) {
        setPublishError(t("serverDownPublish"));
        return;
      }
      const keys = sameNumberGroups.filter((g) => g.combinable).map((g) => g.key);
      if (keys.length > 0) {
        const combined = combineSameNumber(currentTreeRef.current.rows, new Set(keys), retrackRow);
        currentTreeRef.current = { ...currentTreeRef.current, rows: combined };
        saveRows(combined);
      }
      return handlePublish(values);
    },
    [sameNumberGroups, saveRows, handlePublish]
  );

  /**
   * Refresh BOM: reload everything from Onshape (database only for fields
   * Onshape lacks). Saves nothing. With unpublished edits it asks first:
   * "Refresh, keep my edits" (the default) puts them back on the fresh rows
   * (mergeEdits.ts) and lists the ones that clash with Onshape;
   * "Discard and refresh" drops them, and Ctrl+Z brings them back.
   */
  const [discardEdits, setDiscardEdits] = useState<string[] | null>(null);
  const [editConflicts, setEditConflicts] = useState<EditConflict[] | null>(null);
  /** Whether Publish should open once the edit conflicts are answered (it refreshed first). */
  const publishAfterConflictsRef = useRef(false);
  /** The conflicts dialog shows before Publish (its wording and button say so). */
  const [conflictsBeforePublish, setConflictsBeforePublish] = useState(false);
  /** Publish couldn't read Onshape first: it stays off (try again). */
  const [publishCheckFailed, setPublishCheckFailed] = useState(false);
  /**
   * `forPublish`: Publish's own question instead of Refresh's. Refresh asks
   * about cells Onshape changed that were also edited here; Publish asks
   * about every name / material that differs from Onshape's (publishConflicts),
   * plus the edits of items gone from the assembly.
   */
  const refreshKeepingEdits = useCallback(async (options: { forPublish?: boolean } = {}): Promise<{ ok: boolean; conflicts: boolean }> => {
    const before = currentTreeRef.current.rows;
    // Parts whose catalog number was edited here are found by that number (it's their identity).
    const loaded = await loadTree({ lookupNumbers: editedCatalogNumbers(before) });
    if (!loaded) return { ok: false, conflicts: false }; // failed or replaced: the previous tree (with its edits) stays
    const merged = mergeEdits(before, loaded.rows);
    // This page's own edits are put back over Part Studio drafts: they win here (the drafts are re-read).
    if (merged.kept > 0) saveRows(applyCardDrafts(merged.rows, Date.now()));
    const conflicts = options.forPublish
      ? [...merged.conflicts.filter((c) => c.kind === "gone"), ...publishConflicts(merged.rows)]
      : merged.conflicts;
    if (conflicts.length > 0) setEditConflicts(conflicts);
    else if (merged.kept > 0 && !options.forPublish) showToast(merged.kept === 1 ? t("refreshedKeptOne") : t("refreshedKeptMany", { n: merged.kept }));
    return { ok: true, conflicts: conflicts.length > 0 };
  }, [loadTree, saveRows]);

  /**
   * "Take back" in the list of answers: the answer is removed for everyone
   * (same null) and the question is asked again. A Yes had merged the copy
   * away, so the BOM is read again from Onshape (edits kept, as Refresh).
   */
  const [mirrorTakingBack, setMirrorTakingBack] = useState(false);
  const takeBackMirror = useCallback(
    (answer: MirrorAnswer) => {
      if (!mirrorAssembly) return;
      setMirrorTakingBack(true);
      setMirrorAnswer(mirrorAssembly, { kind: answer.kind, mirrored: answer.mirrored, original: answer.original, same: null }, onshapeUserName || undefined).then(
        () => {
          setMirrorTakingBack(false);
          setMirrorSaved(false);
          const key = `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}`;
          const other = (a: MirrorAnswer) => !(a.kind === answer.kind && a.mirrored === answer.mirrored && a.original === answer.original);
          setMirrorAnswers((prev) => ({ key, answers: prev && prev.key === key ? prev.answers.filter(other) : [] }));
          showToast(tBomUi("mirrorTakenBack"));
          if (answer.same) void refreshKeepingEdits();
        },
        (err) => {
          setMirrorTakingBack(false);
          console.warn("[bom] mirror take-back failed:", err);
          showToast(errorLine(tBomUi("mirrorTakeBackFailed"), describePanelError(err, "Mirror answer take-back")));
        }
      );
    },
    [mirrorAssembly, onshapeUserName, refreshKeepingEdits]
  );
  /** The card's Undo: the newest answer is taken back, and its question is shown first again. */
  const lastMirrorAnswer = useMemo(
    () => (answersHere && answersHere.length > 0 ? [...answersHere].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))[0] : null),
    [answersHere]
  );
  /**
   * Separate until a Yes (the user's rule, 2026-12-13): rows that still hold a
   * merge whose Yes is gone (the saved copy, after a take-back here or by a
   * teammate, or a reload that failed) are read again from Onshape, keeping
   * unpublished edits. Once per assembly opened, so a failing reload doesn't loop.
   */
  const remergeCheckedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!answersHere || !mirrorAssembly || loading || publishing || subtreeLoads > 0) return;
    const key = `${mirrorAssembly.documentID}/${mirrorAssembly.elementID}`;
    if (!mergedWithoutYes(rows, answersHere)) return;
    if (remergeCheckedRef.current === key) return;
    remergeCheckedRef.current = key;
    void refreshKeepingEdits();
  }, [answersHere, mirrorAssembly, rows, loading, publishing, subtreeLoads, refreshKeepingEdits]);

  /**
   * Opened from its saved copy but not published for 3 days (or never): it's
   * read again from Onshape, keeping the unpublished edits (the user's rule,
   * 2026-12-24). Once per assembly opened, so a failing reload doesn't loop.
   */
  const autoRefreshedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!rootKey || loading || publishing || subtreeLoads > 0 || cachedAt === null || rows.length === 0) return;
    const key = treeCacheKey(rootKey);
    if (autoRefreshedRef.current === key) return;
    autoRefreshedRef.current = key;
    if (needsAutoRefresh(rootBomDB)) void refreshKeepingEdits();
  }, [rootKey, loading, publishing, subtreeLoads, cachedAt, rows.length, rootBomDB, refreshKeepingEdits]);

  const undoLastMirror = useCallback(() => {
    if (!lastMirrorAnswer) return;
    setMirrorFocus(mirrorQuestionKey({ kind: lastMirrorAnswer.kind, mirroredKey: lastMirrorAnswer.mirrored, originalKey: lastMirrorAnswer.original }));
    takeBackMirror(lastMirrorAnswer);
  }, [lastMirrorAnswer, takeBackMirror]);

  const refreshDiscardingEdits = useCallback(async () => {
    const before = currentTreeRef.current.rows;
    const loaded = await loadTree();
    if (!loaded) return;
    // Undoable: the step before is the fresh rows with the edits put back.
    const merged = mergeEdits(before, loaded.rows);
    if (merged.kept > 0) {
      recordEdit(merged.rows);
      showToast(merged.kept === 1 ? t("discardedOne") : t("discardedMany", { n: merged.kept }));
    }
  }, [loadTree, recordEdit]);
  const applyConflictChoices = useCallback(
    (takeOnshapeFor: EditConflict[]) => {
      setEditConflicts(null);
      if (takeOnshapeFor.length > 0) {
        const before = currentTreeRef.current.rows;
        recordEdit(before); // Ctrl+Z puts the user's values back
        saveRows(takeOnshapeFor.reduce(takeOnshape, before));
      }
      setConflictsBeforePublish(false);
      // Publish refreshed first: its last checks, then its dialog.
      if (publishAfterConflictsRef.current) {
        publishAfterConflictsRef.current = false;
        setPublishError(null);
        setSavedRecords(null);
        setPublishShapes(null);
        setPublishStage("final");
      }
    },
    [recordEdit, saveRows, setPublishShapes]
  );
  const handleRefresh = useCallback(() => {
    const editedItems = currentTreeRef.current.rows.filter((r) => changedFields(r, r.loaded).length > 0);
    // Asked in a panel dialog: window.confirm may not show in Firefox's sidebar.
    if (editedItems.length > 0) setDiscardEdits([...new Set(editedItems.map((r) => r.name))]);
    else void loadTree();
  }, [loadTree]);
  const cancelDiscard = useCallback(() => setDiscardEdits(null), []);

  const busy = loading || publishing || subtreeLoads > 0;
  // For the panel's new-version check: reload by itself only when idle with no unpublished edits.
  const unpublishedEdits = useMemo(() => rows.filter((r) => changedFields(r, r.loaded).length > 0).length, [rows]);
  useEffect(() => {
    setPanelActivity({ unpublishedEdits, busy });
  }, [unpublishedEdits, busy]);
  useEffect(() => () => setPanelActivity({ unpublishedEdits: 0, busy: false }), []);
  /** Opens the Publish dialog (the header button and Ctrl+Shift+Enter). */
  const openPublish = useCallback(() => {
    if (serverDownRef.current) return; // the button is off meanwhile (Ctrl+Shift+Enter too)
    checkServer(); // shown in the header while the dialog is open
    setPublishError(null);
    setSavedRecords(null); // checked again for this dialog
    setPublishShapes(null); // read again for this dialog
    setPublishOpen(true);
    // The user's order: all the checking first (a "checking" box), then the
    // conflicts dialog only if there are clashes, then the Publish dialog,
    // once. Every publish reads Onshape again first, keeping the edits.
    setPublishStage("checking");
    publishOpenRef.current = true; // before the refresh can finish
    setPublishPreparing(true);
    setPublishCheckFailed(false);
    void refreshKeepingEdits({ forPublish: true }).then(({ ok, conflicts }) => {
      setPublishPreparing(false);
      if (!publishOpenRef.current) return; // cancelled meanwhile: the refresh just stays
      if (!ok) {
        // The dialog says why it can't publish (blockedReason), once.
        setPublishCheckFailed(true);
        setPublishStage("dialog");
        return;
      }
      if (conflicts) {
        publishAfterConflictsRef.current = true;
        setConflictsBeforePublish(true);
        setPublishStage("conflicts");
      } else {
        setPublishStage("final");
      }
    });
  }, [checkServer, refreshKeepingEdits, setPublishShapes]);

  /** Cancel while Publish checks: nothing opens; a refresh that finishes later just stays. */
  const cancelPublishChecks = useCallback(() => {
    publishOpenRef.current = false;
    setPublishOpen(false);
  }, []);

  const [showShortcuts, setShowShortcuts] = useState(false);
  const closeShortcuts = useCallback(() => setShowShortcuts(false), []);
  /** Keyboard shortcuts (useBomShortcuts.ts). Dialogs handle their own keys while open. */
  const openShortcuts = useCallback(() => setShowShortcuts(true), []);
  useBomShortcuts({
    paused: !!(publishOpen || discardEdits || editConflicts || showShortcuts || confirmRevertAll),
    busy,
    hasRows: rows.length > 0,
    handleRefresh,
    openPublish,
    undo: history.undo,
    redo: history.redo,
    showShortcuts: openShortcuts,
  });

  if (!rootKey) {
    return (
      <div className="p-8 text-center text-zinc-400">
        {t("waitingContext")}
      </div>
    );
  }

  // Onshape first; the database only for what Onshape doesn't have.
  const displayName = assemblyNameOf(rootOnshapeBom) || rootBomDB?.name || t("assembly");
  const pendingEditCount = rows.reduce((n, r) => n + (r.modified?.length ?? 0), 0);

  return (
    <div className="assembly-bom-page table-theme-vars p-8 flex gap-6">
      <div className="flex-1">
        <BomHeader
          displayName={displayName}
          rootIsPublished={rootIsPublished}
          websiteUrl={rootBomDB?.id ? bomPageUrl(rootBomDB.id) : null}
          loadedAt={loading ? null : loadedAt}
          onshapeChanged={onshapeChanged && !loading}
          serverStatus={serverStatus}
          onCheckServer={checkServer}
          topProblem={topProblem}
          topNumber={topAssembly.number}
          theme={theme}
          busy={busy}
          publishLocked={!!serverDown}
          loading={loading}
          publishing={publishing}
          hasRows={rows.length > 0}
          pendingEditCount={pendingEditCount}
          onRefresh={handleRefresh}
          onPublish={openPublish}
          onShowShortcuts={() => setShowShortcuts(true)}
        />
        {showShortcuts && <ShortcutsHelp onClose={closeShortcuts} />}
        {elsewhereBom && (
          <PublishedElsewhereCover
            bom={elsewhereBom}
            publishedUrl={elsewhereUrl}
            onOpen={() => openExternal(elsewhereUrl)}
          />
        )}

        {error && (
          <div className="mb-6 panel-error-alert" role="alert">
            <p className="font-semibold">{t("loadFailed")}</p>
            <p className="panel-error-block">
              <ErrorLines text={errorText(describePanelError(error, "Loading the BOM"))} icon />
            </p>
          </div>
        )}

        {loading && rows.length === 0 ? (
          <div className="assembly-bom-progress p-8 text-center text-zinc-400">
            <p>{loadProgress ? t("resolvingTree") : t("readingBom")}</p>
            {loadProgress && loadProgress.total > 0 && (
              <>
                <ProgressBar
                  done={loadProgress.done}
                  total={loadProgress.total}
                  trackClassName="mt-3 h-1.5 w-full max-w-xs mx-auto rounded-full bg-zinc-800 overflow-hidden"
                />
                <p className="mt-2 text-xs">
                  {t("itemsProgress", { done: Math.min(loadProgress.done, loadProgress.total), total: loadProgress.total })}
                </p>
                {loadProgress.current && (
                  <p className="mt-1 text-xs text-zinc-500 truncate"><bdi>{loadProgress.current}</bdi></p>
                )}
              </>
            )}
          </div>
        ) : (
          <>
          {loading && (
            <div className="assembly-bom-refreshing mb-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-400">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{t("refreshingFromOnshape")}</span>
                {loadProgress && loadProgress.total > 0 && (
                  <span className="shrink-0">
                    {Math.min(loadProgress.done, loadProgress.total)} / {loadProgress.total}
                  </span>
                )}
              </div>
              {loadProgress && loadProgress.total > 0 && <ProgressBar done={loadProgress.done} total={loadProgress.total} />}
            </div>
          )}
          {publishing && publishProgress && !publishOpen && (
            <div className="assembly-bom-refreshing mb-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-400">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">
                  {publishPhase === "save" ? t("savingToDatabase") : t("uploadingFiles")}
                  {publishProgress.active.length > 1 ? t("itemsAtOnce", { n: publishProgress.active.length }) : ""}
                  {timeLeftSuffix(publishProgress.secondsLeft)}
                </span>
                <span className="shrink-0">
                  {publishProgress.failed > 0 && (
                    <span className="text-amber-400 me-2">{t("problemsCount", { n: publishProgress.failed })}</span>
                  )}
                  {publishProgress.done} / {publishProgress.total}
                </span>
              </div>
              <ProgressBar done={publishProgress.done} total={publishProgress.total} fraction={publishProgress.fill} />
              <div className="mt-1">
                {publishPhase === "upload" ? (
                  <button type="button" className="bom-toolbar-btn" onClick={() => setConfirmStop(true)}>
                    {t("stopPublishingButton")}
                  </button>
                ) : (
                  <span className="font-semibold">{t("savingCantStop")}</span>
                )}
              </div>
              {publishProgress.active.map((item, i) => (
                <div key={i} className="mt-1 truncate text-zinc-500">
                  <bdi>{item.name}</bdi>: {item.step}
                </div>
              ))}
            </div>
          )}
          {!loading && !publishing && cachedAt !== null && (
            <div
              className="assembly-bom-saved-copy mb-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-400"
              role="status"
            >
              <strong>{t("savedCopyFrom", { age: describeAge(cachedAt) })}</strong> {t("savedCopyNote")}
            </div>
          )}
          {!loading && mirrorAnswersUnknown && (
            <div
              className="assembly-bom-mirror-unknown mb-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-400"
              role="status"
            >
              ⚠ {t("mirrorAnswersUnknown")}
            </div>
          )}
          <MirrorQuestion
            questions={mirrorQuestions}
            total={mirrorTotal}
            saved={mirrorSaved}
            busy={mirrorSaving || mirrorTakingBack || publishing}
            canUndo={lastMirrorAnswer !== null}
            onAnswer={answerMirror}
            onLater={laterMirror}
            onUndo={undoLastMirror}
            onSkip={skipMirror}
            placeOf={mirrorPlaceOf}
            onShow={showMirrorRows}
            answers={
              answersHere && answersHere.length > 0 ? (
                <MirrorAnswersList answers={answersHere} names={mirrorNames} busy={mirrorTakingBack || publishing || loading} onTakeBack={takeBackMirror} />
              ) : undefined
            }
          />
          <SameNumberNotice groups={sameNumberGroups} onCombine={combineGroups} />
          <div className="bom-view-switch" role="group" aria-label={t("view")}>
            <button
              type="button"
              className={`bom-toolbar-btn ${treeMode ? "" : "bom-view-switch-active"}`}
              aria-pressed={!treeMode}
              onClick={() => setTreeMode(false)}
            >
              {t("table")}
            </button>
            <button
              type="button"
              className={`bom-toolbar-btn ${treeMode ? "bom-view-switch-active" : ""}`}
              aria-pressed={treeMode}
              onClick={() => setTreeMode(true)}
              title={t("treeTitle")}
            >
              {t("tree")}
            </button>
          </div>
          {treeMode && treeInput ? (
            rows.length > 0 ? (
              <AssemblyTreeView
                input={treeInput}
                viewportClassName="in-panel"
                focus={treeFocus}
              />
            ) : (
              <p className="p-4 text-center text-xs text-zinc-400">{t("nothingLoaded")}</p>
            )
          ) : (
          <>
          <BomToolbar
            search={search}
            setSearch={setSearch}
            searching={!!searchFilter}
            searchMatchCount={searchMatchCount}
            problemCount={problemCount}
            problemsOnly={problemsOnly || missingNumbersOnly}
            missingNumbersOnly={missingNumbersOnly}
            onToggleProblemsOnly={() => {
              // Showing only the items without a catalog number: one click shows everything again.
              if (missingNumbersOnly) setMissingNumbersOnly(false);
              else setProblemsOnly((v) => !v);
            }}
            hasRows={rows.length > 0}
            subtreeLoads={subtreeLoads}
            setAllExpanded={setAllExpanded}
            hideStandardParts={hideStandardParts}
            setHideStandardParts={setHideStandardParts}
            standardPartCount={standardPartCount}
            hideStandardAssemblies={hideStandardAssemblies}
            setHideStandardAssemblies={setHideStandardAssemblies}
            standardAssemblyCount={standardAssemblyCount}
            showSize={showSize}
            setShowSize={setShowSize}
            canUndo={history.canUndo && !busy}
            canRedo={history.canRedo && !busy}
            onUndo={history.undo}
            onRedo={history.redo}
            editedItemCount={busy ? 0 : editedItemCount}
            onRevertAll={onRevertAll}
            onNumNum={numNumAllowed ? () => setNumNumOpen(true) : undefined}
            numNumDisabled={busy}
          />
          {selectedRows.length === 1 && numberSuggestions.has(selectedRows[0].id) && (
            <div
              // The one-row bar: AutoCATNUM (DEMO)'s number for this row's catalog-number problem.
              className="assembly-bom-selection-bar fixed bottom-6 left-2 right-2 z-30 flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/60 bg-zinc-900/95 px-3 py-2 text-xs shadow-lg"
              role="toolbar"
              aria-label={tNumNum("button")}
              data-keep-cell-selection
            >
              <span>{tNumNum("suggests", { number: numberSuggestions.get(selectedRows[0].id)! })}</span>
              <button
                type="button"
                className="bom-toolbar-btn"
                disabled={busy}
                title={tNumNum("demoHint")}
                onClick={() => applyFix(selectedRows[0], "catalogNumber", numberSuggestions.get(selectedRows[0].id)!)}
              >
                {tNumNum("useIt")}
              </button>
            </div>
          )}
          {selectedRows.length > 1 && (
            <SelectionEditBar
              rowCount={selectedRows.length}
              editableCount={selectedEditable.length}
              partTypeCount={selectedTypePickable.length}
              disabled={busy}
              onSet={setOnSelected}
            />
          )}
          <div onContextMenuCapture={onTableContextMenu}>
          <Table
            data={tableRows}
            columnsData={columns}
            setData={(newData) => handleTableEdit(newData as AssemblyBomRow[])}
            newRowFunction={undefined}
            initialSort={{ key: "catalogNumber", direction: "asc" }}
            // Like Excel's freeze panes: header row + avatar and name stay visible.
            stickyHeader
            frozenColumns={2}
            rowFilter={searchFilter}
            hideRow={hideRow}
            // Excel-style grid (always on): select cells, Ctrl+C / Ctrl+V / Ctrl+D, and the bar above for several rows.
            onSelectionChange={setSelectedRows}
            // Ctrl+Z / Ctrl+Y are the page's own undo (useBomShortcuts), which also covers edits outside the table.
            history={false}
            // Bought items (Standard Content, vendor parts, items marked standard, a bought sub-assembly's insides) get a tinted row.
            rowTone={(row) => (isStandardRow(row as AssemblyBomRow) || (row as AssemblyBomRow).insideBought ? "standard" : undefined)}
            // The shown mirrored-copy question's rows, tagged; the row numbers, for its text; showing its rows.
            rowMark={mirrorRowMark ? (row) => mirrorRowMark(row as AssemblyBomRow) : undefined}
            onRowNumbers={setRowNumbers}
            apiRef={tableApiRef}
          />
          </div>
          {rowMenu && (
            <RowMenu
              x={rowMenu.x}
              y={rowMenu.y}
              problem={rowMenuProblem}
              fix={rowMenuFix}
              canEdit={!busy}
              inDatabase={rowMenu.row.source === "db"}
              onApplyFix={applyRowMenuFix}
              suggestion={numberSuggestions.get(rowMenu.row.id)}
              onUseSuggestion={() => {
                const number = numberSuggestions.get(rowMenu.row.id);
                if (number) applyFix(rowMenu.row, "catalogNumber", number);
              }}
              onOpenWebsite={() =>
                openExternal(rowMenu.row.isAssembly ? bomPageUrl(rowMenu.row.id) : partPageUrl(recordIdOf(rowMenu.row)))
              }
              onCopyOnshapeLink={() =>
                copyText(rowMenu.row.onshapeURL || buildOnshapeElementURL(context.server, keyOf(rowMenu.row)), t("linkCopied"), t("linkCopyFailed"))
              }
              onClose={closeRowMenu}
            />
          )}
          </>
          )}
          </>
        )}

        {publishOpen && (publishStage === "checking" || publishStage === "final") && (
          <PublishCheckingModal
            steps={[
              {
                text: t("checkingOnshape"),
                state: publishStage === "checking" ? "running" : "done",
                ...(publishStage === "checking" && loadProgress
                  ? { done: loadProgress.done, total: loadProgress.total, current: loadProgress.current }
                  : {}),
              },
              {
                text: t("checkingNumbers"),
                state: publishStage === "checking" ? "waiting" : savedRecords === null ? "running" : "done",
              },
              {
                text: t("checkingShapes"),
                state: publishStage === "checking" ? "waiting" : publishShapes === null ? "running" : "done",
                ...(shapesProgress ? { done: shapesProgress.done, total: shapesProgress.total } : {}),
              },
            ]}
            onCancel={cancelPublishChecks}
          />
        )}
        {numNumOpen && numNumAllowed && (
          <NumNumDialog rows={madeRows} top={topAssembly} topWritable={rootKey?.wvmType === "w"} onApply={applyNumNum} onCancel={() => setNumNumOpen(false)} />
        )}
        {publishOpen && publishStage === "dialog" && (
          <PublishBomModal
            open
            mode={rootIsPublished ? "update" : "publish"}
            initialValues={{
              // Onshape first; the database for what Onshape doesn't have.
              name: displayName,
              catalogNumber: topAssembly.number,
              comments: rootBomDB?.comments || "",
              defaultEngineer: onshapeUserName,
            }}
            onCancel={() => (publishing ? undefined : setPublishOpen(false))}
            readyParts={
              readyPartsPlan && readyPartsPlan.ready.length > 0 && readyPartsPlan.held.length > 0
                ? { parts: readyPartsPlan.ready, held: readyPartsPlan.held, onPublish: () => void publishReadyParts(), status: readyStatus }
                : null
            }
            onSubmit={handlePublishWithChecks}
            submitting={publishing}
            progress={publishProgress}
            preview={publishPreview}
            checks={publishChecks}
            missingCatalogNumbers={missingCatalogNumbers}
            onShowMissingCatalogNumbers={showMissingCatalogNumbers}
            checking={savedRecords === null}
            error={publishError}
            changes={publishChanges}
            checkingShapes={publishShapes === null}
            phase={publishPhase}
            fileStates={
              fileStatesAsk
                ? {
                    pending: fileStatesAsk.pending,
                    notice: fileStatesAsk.notice,
                    onSave: async (choices) => {
                      // Serv's route; the step stays open with the error if it fails. Some part
                      // with nothing pending any more: the list is read again, to check and save again.
                      const result = await decideFiles(woFilesApi, fileStatesAsk.pending, choices, fileStatesAsk.bomID);
                      if ("pending" in result) {
                        setFileStatesAsk({ ...fileStatesAsk, pending: result.pending, notice: tWoFiles(result.reason === "drawingsOnly" ? "statesDrawingsOnly" : "statesNothingPending") });
                      } else {
                        fileStatesAsk.resolve();
                        setFileStatesAsk(null);
                      }
                    },
                  }
                : null
            }
            onStop={() => setConfirmStop(true)}
            // A saved copy (or Onshape changed): the dialog reloads first (openPublish).
            preparing={null}
            blockedReason={
              !publishPreparing && (publishCheckFailed || cachedAt !== null)
                ? t("publishBlocked")
                : null
            }
          />
        )}

        {confirmRevertAll && (
          <ConfirmModal
            title={t("revertTitle")}
            message={
              <p>{t("revertMessage", { n: editedItemCount, key: SHORTCUTS.undo })}</p>
            }
            confirmLabel={t("revertAll")}
            onCancel={() => setConfirmRevertAll(false)}
            onConfirm={() => {
              setConfirmRevertAll(false);
              revertRows(null);
            }}
          />
        )}

        {discardEdits && (
          <ConfirmModal
            title={t("keepTitle")}
            message={
              <>
                <p>{counted(t, discardEdits.length, "keepLeadOne", "keepLeadMany")}</p>
                <ul className="mt-2 list-disc ps-5 text-sm text-zinc-300">
                  {discardEdits.slice(0, 5).map((name, i) => (
                    <li key={i} className="truncate">
                      <bdi>{name}</bdi>
                    </li>
                  ))}
                  {discardEdits.length > 5 && <li>{t("andMore", { n: discardEdits.length - 5 })}</li>}
                </ul>
                <p>{t("keepBody")}</p>
              </>
            }
            confirmLabel={t("keepConfirm")}
            onCancel={cancelDiscard}
            onConfirm={() => {
              setDiscardEdits(null);
              void refreshKeepingEdits();
            }}
            secondary={{
              label: t("discardAndRefresh"),
              onClick: () => {
                setDiscardEdits(null);
                void refreshDiscardingEdits();
              },
            }}
          />
        )}
        {confirmStop && publishPhase === "upload" && (
          <ConfirmModal
            title={t("stopTitle")}
            message={<p>{t("stopMessage")}</p>}
            confirmLabel={t("stop")}
            cancelLabel={t("keepPublishing")}
            onCancel={() => setConfirmStop(false)}
            onConfirm={() => {
              setConfirmStop(false);
              publishStopRef.current = true;
            }}
          />
        )}
        {editConflicts && (
          <EditConflictsModal conflicts={editConflicts} beforePublish={conflictsBeforePublish} onDone={applyConflictChoices} />
        )}

        {publishError && !publishOpen && (
          <div className="mt-4 p-3 bg-red-900/50 border border-red-500 rounded-lg text-red-200 text-sm">
            <ErrorLines text={publishError} icon />
          </div>
        )}
      </div>
    </div>
  );
}