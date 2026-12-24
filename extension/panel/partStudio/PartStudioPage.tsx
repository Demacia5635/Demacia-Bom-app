/**
 * The side panel on a Part Studio tab (the user's feature #2, 2026-12-06):
 * every part as a card; "Publish to BOM" saves that one part's record, so
 * every BOM that uses it shows the latest. One part at a time; no BOM line is
 * added. Edits follow the BOM table's rules (applyTableEdit) and stay in this
 * panel until that part is published.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setUpdatedBy } from "../../../shared/util/api/ApiService";
import ThemePicker from "../../../shared/theme/ThemePicker";
import { closeMenuOnOutsideEvents } from "../../../shared/table/hooks/useRowContextMenu";
import { openExternal } from "../../../shared/util/misc/openExternal";
import { getAllRecords, getPartsUsedIn, getSuppressedParts, setPartSuppressed, type OnshapeKey, type UsedInBom } from "../bom/api/bomApi";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { getOnshapeUserName } from "../bom/load/onshapeSession";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { buildOnshapeElementURL } from "../bom/models/onshapeKeys";
import { publishPart, PublishPartError, type PublishPartResult } from "../bom/publish/publishPart";
import { mergeEdits } from "../bom/rows/mergeEdits";
import { applyCardDrafts, clearCardDraft, saveCardDraft } from "../bom/rows/cardDrafts";
import { changedFields, isLockedRow } from "../bom/rows/rowRules";
import { rowDesignerText } from "../bom/rows/designer";
import { updateOnshapePartMetadata } from "../bom/api/bomApi";
import { canWriteNumbers, isPartOf, numberChanges, onshapeNumberOf, withOnshapeNumber, writeNumber } from "./onshapeNumbers";
import { applyTableEdit } from "../bom/rows/tableEdit";
import { partPageUrl } from "../bom/rows/websiteLinks";
import { usePanelThemeSetting } from "../app/theme";
import { createRunGate } from "./runGate";
import ErrorLines from "../errors/ErrorLines";
import { describePanelError, errorLine } from "../errors/panelError";
import { PANEL_BUILD, PANEL_VERSION, versionLine } from "../app/panelUpdate";
import { useOnshapeContext } from "../onshape/onshapeHostShim";
import { onshapeJson } from "../onshape/onshapeDirect";
import { cancelImageVersionCheck } from "../onshape/imageCache";
import { usePanelServerDown } from "../server/panelServerStatus";
import { setTelemetryAssembly, withOperation } from "../telemetry/telemetry";
import { showToast } from "../toasts/toastStore";
import { loadPartStudio, readPartDetails, type SavedExtras } from "./loadPartStudio";
import PartCard from "./PartCard";
import {
  cardProblems,
  heldBack,
  cardRecordId,
  cardStatus,
  isSuppressed,
  partPublishChecks,
  publishAllPlan,
  publishBlocker,
  revisionNote,
  type CardFacts,
  type CardStatus,
  type PublishAllPlan,
} from "./partCards";
import PublishPartModal from "./PublishPartModal";
import PublishAllModal, { type PublishAllResult, type PublishAllRun } from "./PublishAllModal";
import "./partStudio.css";
import { useLanguage } from "../i18n/language";
import { tPs as t } from "../i18n/texts/partStudio";
import { catalogProblemIds, studioAssemblyNumber, suggestStudioNumbers } from "../bom/numnum/numberSuggestions";
import { canUseNumNum, withCatalogNumbers } from "../bom/numnum/numNumPlan";
import NumNumDialog from "../bom/components/dialogs/NumNumDialog";
import { tNumNum } from "../i18n/texts/numNum";
import { useGoogleUser } from "../signIn/googleUser";

type Filter = "all" | CardStatus | "problems";
/** Each filter chip and its words (looked up when drawn, in the language then). */
const FILTERS = [
  ["all", "filterAll"],
  ["new", "filterNew"],
  ["changed", "filterChanged"],
  ["current", "filterCurrent"],
  ["problems", "filterProblems"],
] as const satisfies readonly (readonly [Filter, string])[];
const ENGINEER_SUGGESTIONS_MAX = 30;
/** "Hide suppressed" is remembered on this computer (on unless turned off). */
const HIDE_SUPPRESSED_KEY = "demacia-bom:partStudio.showSuppressed";
const readHideSuppressed = () => {
  try {
    return localStorage.getItem(HIDE_SUPPRESSED_KEY) !== "1";
  } catch {
    return true;
  }
};

export default function PartStudioPage() {
  /** ENG / עבר: redraws, and the problem texts are made again. */
  const lang = useLanguage();
  const context = useOnshapeContext();
  const theme = usePanelThemeSetting();
  const key = useMemo<OnshapeKey | null>(() => {
    if (!context.documentId || !context.elementId) return null;
    const wvm = context.workspaceId
      ? { wvmType: "w", wvmID: context.workspaceId }
      : context.versionId
        ? { wvmType: "v", wvmID: context.versionId }
        : context.microversionId
          ? { wvmType: "m", wvmID: context.microversionId }
          : null;
    return wvm ? { documentID: context.documentId, elementID: context.elementId, ...wvm } : null;
  }, [context.documentId, context.elementId, context.workspaceId, context.versionId, context.microversionId]);
  const configuration = context.configuration ?? "";
  const server = context.server;

  const [rows, setRows] = useState<AssemblyBomRow[]>([]);
  const [saved, setSaved] = useState<Map<string, SavedExtras>>(new Map());
  const [shapeChanged, setShapeChanged] = useState<Set<string>>(new Set());
  const [modelChanged, setModelChanged] = useState<Set<string>>(new Set());
  const [usedIn, setUsedIn] = useState<Map<string, UsedInBom[]> | null>(null);
  const [studioName, setStudioName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<{ rowId: string; x: number; y: number } | null>(null);
  /** AutoCATNUM (DEMO) on this Part Studio (the user's request, 2026-12-22): every signed-in member, as on the BOM page. */
  const numNumAllowed = canUseNumNum(useGoogleUser());
  const [numNumOpen, setNumNumOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ rowId: string; checks: PublishCheck[]; checking: boolean; error: string | null } | null>(null);
  const [publishing, setPublishing] = useState<{ rowId: string; step: string } | null>(null);
  /** "Publish all": its plan and checks, then its run, then each part's outcome. */
  const [bulk, setBulk] = useState<{
    plan: PublishAllPlan;
    checks: PublishCheck[];
    /** The parts with a warning among the checks (Publish ready leaves them out). */
    warned: ReadonlySet<string>;
    checking: boolean;
    /** The parts being published (all ready ones, or only those with nothing to check). */
    parts: AssemblyBomRow[] | null;
    run: PublishAllRun | null;
    results: PublishAllResult[] | null;
  } | null>(null);
  /** Stop pressed during "Publish all": it ends after the current part. */
  const stopAll = useRef(false);
  /** One publish (single or all) at a time, even before `publishing` re-renders. */
  const [publishGate] = useState(createRunGate);
  const [userName, setUserName] = useState("");
  /** Part IDs of the suppressed parts (helper parts); null while unknown or when the server can't say. */
  const [suppressed, setSuppressed] = useState<Set<string> | null>(null);
  const [hideSuppressed, setHideSuppressed] = useState(readHideSuppressed);
  const { down: serverDown } = usePanelServerDown();
  /** The rows as last rendered, for handlers and the load (set after each render). */
  const rowsRef = useRef(rows);
  useLayoutEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  /** The Part Studio shown now (a write checks it just before it's sent). */
  const keyRef = useRef(key);
  useLayoutEffect(() => {
    keyRef.current = key;
  }, [key]);
  /** Each part's number in Onshape when the page loaded it (what Undo edits writes back), by row ID. */
  const numberAtLoad = useRef(new Map<string, string>());
  useEffect(() => {
    numberAtLoad.current = new Map();
  }, [key]);
  /** Why a part's number isn't in Onshape (its last write failed), by row ID. */
  const [numberErrors, setNumberErrors] = useState<ReadonlyMap<string, string>>(new Map());
  /** Number writes, one at a time, in order. */
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  /** Writes these numbers (by row ID) to Onshape (onshapeNumbers.ts). */
  const writeNumbers = useCallback((numbers: ReadonlyMap<string, string>) => {
    if (!canWriteNumbers(keyRef.current)) return;
    for (const [rowId, number] of numbers) {
      writeQueue.current = writeQueue.current.then(async () => {
        const row = rowsRef.current.find((r) => r.id === rowId);
        if (!row) return;
        const forget = () =>
          setNumberErrors((m) => {
            if (!m.has(rowId)) return m;
            const n = new Map(m);
            n.delete(rowId);
            return n;
          });
        try {
          const done = await writeNumber(row, number, (r) => isPartOf(r, keyRef.current), updateOnshapePartMetadata);
          if (done === "written") setRows((rs) => rs.map((r) => (r.id === rowId ? withOnshapeNumber(r, number) : r)));
          forget();
        } catch (err) {
          const why = describePanelError(err, "Writing the number to Onshape", number);
          console.warn("[part studio] number not written:", err);
          setNumberErrors((m) => new Map(m).set(rowId, errorLine(t("numberNotWritten"), why)));
          showToast(errorLine(t("numberNotWrittenToast", { name: row.name }), why));
        }
      });
    }
  }, []);

  /** Bumped by every load: answers from an older one are dropped. */
  const loadRun = useRef(0);

  useEffect(() => {
    // Cards don't use the BOM's model-change check: an assembly left before its
    // check finished would otherwise hold every picture back 8 s, then send them
    // all at once (6.1.0's "Image Load Failed").
    cancelImageVersionCheck();
  }, []);

  useEffect(() => {
    let cancelled = false;
    getOnshapeUserName().then((name) => {
      setUpdatedBy(name || null); // the server records who saved
      if (!cancelled) setUserName(name);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async () => {
    if (!key) return;
    const run = ++loadRun.current;
    const stale = () => run !== loadRun.current;
    setLoading(true);
    setError(null);
    try {
      onshapeJson<{ name?: string }[]>(
        `/v9/documents/d/${key.documentID}/${key.wvmType}/${key.wvmID}/elements?elementId=${key.elementID}`
      ).then(
        (els) => {
          if (stale()) return;
          const name = (Array.isArray(els) && els[0]?.name) || "";
          setStudioName(name);
          setTelemetryAssembly(name || "Part Studio", key.documentID, key.elementID);
        },
        () => {}
      );
      const loaded = await withOperation("Load Part Studio", () => loadPartStudio(server, key, configuration, stale));
      if (stale()) return;
      // A refresh keeps the edits not published yet (as Refresh BOM). Card
      // edits made before (here or in another Part Studio tab) come back from
      // their drafts (cardDrafts.ts); this page's own edits are the newest.
      const before = rowsRef.current;
      const nextRows = applyCardDrafts(before.length ? mergeEdits(before, loaded.rows).rows : loaded.rows, before.length ? Date.now() : 0);
      setRows(nextRows);
      for (const r of loaded.rows) if (!numberAtLoad.current.has(r.id)) numberAtLoad.current.set(r.id, onshapeNumberOf(r));
      setSaved(loaded.saved);
      setShapeChanged(new Set());
      setModelChanged(new Set());
      setLoading(false);
      getPartsUsedIn(nextRows.map(cardRecordId)).then((map) => !stale() && setUsedIn(map));
      getSuppressedParts(key.documentID, key.elementID).then((set) => !stale() && setSuppressed(set));
      const details = await readPartDetails(
        nextRows,
        (rowId, size) => {
          if (stale()) return;
          // Read from Onshape now: not a saved one (sizeVersion undefined).
          setRows((rs) => rs.map((r) => (r.id === rowId ? { ...r, size, sizeVersion: undefined } : r)));
        },
        stale
      );
      if (stale()) return;
      setShapeChanged(details.shapeChanged);
      setModelChanged(details.modelChanged);
    } catch (err: any) {
      if (stale()) return;
      console.warn("[part studio] load failed:", err);
      setError(errorLine(t("loadFailed"), describePanelError(err, "Reading the Part Studio")));
      setLoading(false);
    }
  }, [key, server, configuration]);

  useEffect(() => {
    const runs = loadRun;
    // Loading is syncing with Onshape and the database: its loading state is set right away.
    // eslint-disable-next-line react/set-state-in-effect
    void load();
    return () => {
      runs.current++; // drop the answers of this load
    };
  }, [load]);

  const factsOf = useCallback(
    (row: AssemblyBomRow): CardFacts => ({ saved: saved.get(row.id), shapeChanged: shapeChanged.has(row.id), modelChanged: modelChanged.has(row.id) }),
    [saved, shapeChanged, modelChanged]
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the texts are in the language now
  const problems = useMemo(() => cardProblems(rows, userName, suppressed), [rows, userName, suppressed, lang]);
  // AutoCATNUM (DEMO)'s numbers for the cards' catalog-number problems (numberSuggestions.ts): worked out here, nothing sent.
  const suggestions = useMemo(
    () =>
      suggestStudioNumbers(
        rows.filter((r) => !isSuppressed(r, suppressed)),
        catalogProblemIds(problems),
        usedIn ? (r) => usedIn.get(cardRecordId(r)) : null
      ),
    [rows, suppressed, problems, usedIn]
  );
  const readyCount = useMemo(() => publishAllPlan(rows, factsOf, suppressed).ready.length, [rows, factsOf, suppressed]);
  const suppressedCount = useMemo(() => rows.filter((r) => isSuppressed(r, suppressed)).length, [rows, suppressed]);

  const toggleSuppressed = (row: AssemblyBomRow) => {
    if (!key || suppressed === null) return;
    const on = !suppressed.has(row.entityID);
    const flip = (set: Set<string> | null, value: boolean) => {
      const next = new Set(set ?? []);
      if (value) next.add(row.entityID);
      else next.delete(row.entityID);
      return next;
    };
    setSuppressed((set) => flip(set, on)); // shown at once; undone if the server says no
    setPartSuppressed(key.documentID, key.elementID, row.entityID, on, userName).then(
      () => showToast(t(on ? "suppressedToast" : "unsuppressedToast", { name: row.name })),
      (err) => {
        setSuppressed((set) => flip(set, !on));
        console.warn("[part studio] suppress failed:", err);
        showToast(errorLine(t(on ? "suppressFailed" : "unsuppressFailed", { name: row.name }), describePanelError(err, on ? "Suppress" : "Unsuppress", String(row.catalogNumber || row.name || ""))));
      }
    );
  };
  const busy = loading || publishing !== null;
  const publishOff = busy || !!serverDown;

  /** The parts AutoCATNUM numbers: not suppressed helpers; locked ones are skipped by the plan. */
  const numNumRows = useMemo(() => rows.filter((r) => !isSuppressed(r, suppressed)), [rows, suppressed]);
  /** The range the studio's parts are in (their numbers say it), else none: the dialog asks for a start. */
  const numNumTop = useMemo(
    () => ({ name: studioName, number: studioAssemblyNumber(numNumRows.filter((r) => !isLockedRow(r))) ?? "" }),
    [studioName, numNumRows]
  );
  const applyNumNum = (numbers: Map<string, string>) => {
    setNumNumOpen(false);
    if (numbers.size === 0) return;
    const { nextRows, blocked } = applyTableEdit(rowsRef.current, withCatalogNumbers(rowsRef.current, numbers), busy);
    if (blocked) showToast(t("cantChangeNow"));
    const changes = numberChanges(rowsRef.current, nextRows);
    setRows(nextRows);
    rowsRef.current = nextRows;
    writeNumbers(changes);
    showToast(numbers.size === 1 ? tNumNum("appliedStudioOne") : tNumNum("appliedStudioMany", { n: numbers.size }));
  };
  const edit = (rowId: string, field: keyof AssemblyBomRow, value: string | boolean) => {
    const { nextRows, blocked } = applyTableEdit(
      rowsRef.current,
      rowsRef.current.map((r) => (r.id === rowId ? ({ ...r, [field]: value } as AssemblyBomRow) : r)),
      busy
    );
    if (blocked) showToast(t("cantChangeNow"));
    const changes = field === "catalogNumber" ? numberChanges(rowsRef.current, nextRows) : new Map<string, string>();
    // Kept as drafts, so the assembly page (and this page, opened again) shows them.
    const previous = new Set(rowsRef.current);
    for (const r of nextRows) if (!previous.has(r)) saveCardDraft(r);
    setRows(nextRows);
    rowsRef.current = nextRows;
    writeNumbers(changes);
  };
  const revert = (rowId: string) => {
    const row = rowsRef.current.find((r) => r.id === rowId);
    if (!row || !row.baseline) return;
    let back = { ...row, ...(row.source === "db" ? row.baseline : row.loaded) } as AssemblyBomRow;
    // The number goes back to what Onshape had at load (written back if it was changed there since).
    const atLoad = numberAtLoad.current.get(rowId);
    const writeBack = atLoad !== undefined && canWriteNumbers(keyRef.current) && !isLockedRow(row);
    if (writeBack) back = { ...back, catalogNumber: atLoad };
    back = { ...back, modified: writeBack ? changedFields(back, back.baseline ?? back.loaded) : [] };
    const nextRows = rowsRef.current.map((r) => (r.id === rowId ? back : r));
    saveCardDraft(back); // reverted: its draft goes too
    setRows(nextRows);
    rowsRef.current = nextRows;
    if (writeBack && atLoad !== onshapeNumberOf(row)) writeNumbers(new Map([[rowId, atLoad]]));
  };

  const openPublish = (rowId: string) => {
    const row = rowsRef.current.find((r) => r.id === rowId);
    if (!row) return;
    setConfirm({ rowId, checks: [], checking: true, error: null });
    getAllRecords().then(
      (records) => setConfirm((c) => (c && c.rowId === rowId ? { ...c, checks: partPublishChecks(row, records), checking: false } : c)),
      () => setConfirm((c) => (c && c.rowId === rowId ? { ...c, checks: partPublishChecks(row, "failed"), checking: false } : c))
    );
  };

  /** A part was published: the card shows its saved state. */
  const applyPublished = (row: AssemblyBomRow, result: PublishPartResult) => {
    clearCardDraft(row);
    setRows((rs) => rs.map((r) => (r.id === row.id ? result.row : r)));
    setSaved((m) => new Map(m).set(row.id, { mass: result.row.massUnknown ? m.get(row.id)?.mass : result.row.mass, size: result.row.size || m.get(row.id)?.size }));
    const without = (set: Set<string>) => {
      const n = new Set(set);
      n.delete(row.id);
      return n;
    };
    setShapeChanged(without);
    setModelChanged(without);
  };

  const openPublishAll = () => {
    const plan = publishAllPlan(rowsRef.current, factsOf, suppressed);
    if (plan.ready.length === 0) return;
    stopAll.current = false;
    setBulk({ plan, checks: [], warned: new Set(), checking: true, parts: null, run: null, results: null });
    // Each part's own checks (its number used elsewhere, its record under another part), named.
    const checked = (records: Parameters<typeof partPublishChecks>[1]) => {
      const perPart = plan.ready.map((row) => ({ row, checks: partPublishChecks(row, records) }));
      return {
        checks: perPart.flatMap(({ row, checks }) => checks.map((c) => ({ ...c, text: `${row.name}: ${c.text}` }))),
        warned: new Set(perPart.filter(({ checks }) => checks.some((c) => c.kind !== "note")).map(({ row }) => row.id)),
        checking: false,
      };
    };
    getAllRecords().then(
      (records) => setBulk((b) => (b && !b.run && !b.results ? { ...b, ...checked(records) } : b)),
      () => setBulk((b) => (b && !b.run && !b.results ? { ...b, ...checked("failed") } : b))
    );
  };

  /**
   * Publishes the plan's parts one after another (each as its own Publish); a
   * failure doesn't stop the rest. `onlyReady`: only those with no warning or
   * problem (Publish ready); the others stay New or Changed.
   */
  const doPublishAll = (onlyReady: boolean) => publishGate.run(() => publishAll(onlyReady));
  const publishAll = async (onlyReady: boolean) => {
    const plan = bulk?.plan;
    if (!plan || publishing) return;
    const held = onlyReady ? heldBack(plan, bulk.warned, problems) : new Set<string>();
    const parts = plan.ready.filter((r) => !held.has(r.id));
    if (parts.length === 0) return;
    setBulk((b) => (b ? { ...b, parts } : b));
    const results: PublishAllResult[] = [];
    const total = parts.length;
    await withOperation("Publish all parts", async () => {
      for (let i = 0; i < total; i++) {
        if (stopAll.current) break;
        // The row as it is now (edits are locked while this runs).
        const row = rowsRef.current.find((r) => r.id === parts[i].id) ?? parts[i];
        const step = (s: string) => {
          setPublishing({ rowId: row.id, step: s });
          setBulk((b) => (b ? { ...b, run: { index: i, total, name: row.name, step: s, stopping: stopAll.current } } : b));
        };
        step(t("stepStarting"));
        try {
          const result = await publishPart(row, { server, defaultEngineer: userName, onStep: step });
          applyPublished(row, result);
          results.push({ rowId: row.id, name: row.name, ok: true, ...(result.problems.length ? { message: t("notAllSaved", { problem: result.problems[0] }) } : {}) });
        } catch (err) {
          const message = err instanceof PublishPartError ? err.message : errorLine(t("publishFailed"), describePanelError(err, "Publish part", String(row.catalogNumber || row.name || "")));
          results.push({ rowId: row.id, name: row.name, ok: false, message });
        }
      }
    }).catch(() => {});
    setPublishing(null);
    setBulk((b) => (b ? { ...b, run: null, results: [...results] } : b));
    const ok = results.filter((r) => r.ok).length;
    showToast(`${t(total === 1 ? "publishedOfOne" : "publishedOfMany", { ok, total })}${ok < results.length ? t("failedCount", { n: results.length - ok }) : ""}.`);
  };

  const doPublish = () => publishGate.run(publishOne);
  const publishOne = async () => {
    const row = confirm && rowsRef.current.find((r) => r.id === confirm.rowId);
    if (!row || publishing) return;
    const facts = factsOf(row);
    setPublishing({ rowId: row.id, step: t("stepStarting") });
    setConfirm((c) => (c ? { ...c, error: null } : c));
    try {
      const result = await withOperation("Publish part", () =>
        publishPart(row, { server, defaultEngineer: userName, onStep: (step) => setPublishing({ rowId: row.id, step }) })
      );
      applyPublished(row, result);
      setConfirm(null);
      const rev = revisionNote(result.row, {}).now;
      showToast(
        rev !== "—"
          ? t("publishedPartRevision", { name: result.row.name, revision: (facts.shapeChanged ? revisionNote(row, facts).next : rev) ?? rev })
          : t("publishedPart", { name: result.row.name })
      );
      if (result.problems.length > 0) {
        console.warn("[publish part] problems:", result.problems);
        showToast(t("notAllSavedRetry", { problem: result.problems[0] }));
      }
    } catch (err) {
      const message = err instanceof PublishPartError ? err.message : errorLine(t("publishFailed"), describePanelError(err, "Publish part", String(row.catalogNumber || row.name || "")));
      setConfirm((c) => (c ? { ...c, error: message } : c));
    } finally {
      setPublishing(null);
    }
  };

  // The card menu closes on a press outside it, Escape, scrolling or resizing.
  useEffect(() => {
    if (!menu) return;
    const card = document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(menu.rowId)}"]`);
    const stop = closeMenuOnOutsideEvents((reason) => {
      setMenu(null);
      if (reason === "escape") card?.focus({ preventScroll: true });
    });
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".ps-menu button:not(:disabled)")?.focus());
    return stop;
  }, [menu]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, new: 0, changed: 0, current: 0, problems: 0 };
    for (const r of rows) {
      // Suppressed parts count nowhere (they're helper parts, not the Part Studio's own).
      if (isSuppressed(r, suppressed)) continue;
      c.all++;
      c[cardStatus(r, factsOf(r))]++;
      if (problems.has(r.id)) c.problems++;
    }
    return c;
  }, [rows, problems, factsOf, suppressed]);
  const shown = rows.filter((r) => {
    if (isSuppressed(r, suppressed)) {
      if (hideSuppressed || filter !== "all") return false;
    }
    if (filter === "problems" ? !problems.has(r.id) : filter !== "all" && cardStatus(r, factsOf(r)) !== filter) return false;
    const q = query.trim().toLowerCase();
    return !q || [r.name, r.catalogNumber, r.material, r.engineer, rowDesignerText(r)].some((s) => String(s ?? "").toLowerCase().includes(q));
  });
  const materials = useMemo(() => [...new Set(rows.map((r) => String(r.material ?? "").trim()).filter(Boolean))].sort(), [rows]);
  const engineers = useMemo(
    () => [...new Set([userName, ...rows.map((r) => String(r.engineer ?? "").trim())].filter((e) => e && e !== "Standard Part"))].slice(0, ENGINEER_SUGGESTIONS_MAX),
    [rows, userName]
  );
  const menuRow = menu ? rows.find((r) => r.id === menu.rowId) : undefined;
  const confirmRow = confirm ? rows.find((r) => r.id === confirm.rowId) : undefined;
  const onshapeLink = (r: AssemblyBomRow) => r.onshapeURL || (key ? buildOnshapeElementURL(server, key) : "");

  if (!key) return <div className="p-4 text-sm text-zinc-500">{t("openPartStudio")}</div>;

  return (
    <div className="ps-page">
      <header className="ps-header">
        <div className="ps-title-row">
          <div className="ps-title" title={PANEL_BUILD ? `Website ${PANEL_VERSION ? `${PANEL_VERSION} · ` : ""}build ${PANEL_BUILD}` : undefined}>
            <span className="ps-kind">Part Studio</span>
            <span className="ps-name" title={studioName}>
              <bdi>{studioName || "…"}</bdi>
            </span>
          </div>
          <div className="ps-actions">
            {theme && (
              <ThemePicker
                value={theme.theme}
                onChange={theme.choose}
                buttonClassName="p-1.5 rounded-md text-sm whitespace-nowrap text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              />
            )}
            {numNumAllowed && (
              <button type="button" className="ps-btn-secondary" onClick={() => setNumNumOpen(true)} disabled={busy || rows.length === 0} title={tNumNum("buttonTitle")}>
                {tNumNum("button")}
              </button>
            )}
            <button
              type="button"
              className="ps-btn-secondary"
              onClick={openPublishAll}
              disabled={publishOff || readyCount === 0}
              title={readyCount === 0 ? t("nothingToPublish") : t("publishAllTitle")}
            >
              {t("publishAllButton", { n: readyCount })}
            </button>
            <button type="button" className="ps-btn-secondary" onClick={() => void load()} disabled={busy} title={t("refreshTitle")}>
              {loading ? t("refreshing") : t("refresh")}
            </button>
          </div>
        </div>
        {versionLine() && <p className="ps-version">{versionLine()}</p>}
        <input className="ps-search" type="search" placeholder={t("searchPlaceholder")} aria-label={t("searchLabel")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="ps-filters" role="tablist" aria-label={t("showLabel")}>
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={`ps-chip ps-chip-${k}${filter === k ? " on" : ""}`} onClick={() => setFilter(k)}>
              {t(label)} <span className="ps-chip-n">{counts[k]}</span>
            </button>
          ))}
        </div>
        {suppressedCount > 0 && (
          <label className="ps-hide-suppressed">
            <input
              type="checkbox"
              checked={hideSuppressed}
              onChange={(e) => {
                setHideSuppressed(e.target.checked);
                try {
                  localStorage.setItem(HIDE_SUPPRESSED_KEY, e.target.checked ? "0" : "1");
                } catch {
                  // not remembered
                }
              }}
            />
            {t("hideSuppressed", { n: suppressedCount })}
          </label>
        )}
        {serverDown && <p className="ps-note-line">{t("serverDown")}</p>}
      </header>

      {error ? (
        <div className="ps-error" role="alert">
          <ErrorLines text={error} icon />{" "}
          <button type="button" className="ps-link" onClick={() => void load()}>
            {t("tryAgain")}
          </button>
        </div>
      ) : loading && rows.length === 0 ? (
        <p className="ps-empty">{t("readingParts")}</p>
      ) : rows.length === 0 ? (
        <p className="ps-empty">{t("noParts")}</p>
      ) : (
        <div className="ps-cards">
          {shown.map((row) => (
            <PartCard
              key={row.id}
              row={row}
              facts={factsOf(row)}
              problems={problems.get(row.id)}
              suggestion={suggestions.get(row.id)}
              numberNote={
                !canWriteNumbers(key) && !isLockedRow(row)
                  ? t("numbersNeedWorkspace")
                  : numberErrors.has(row.id)
                    ? numberErrors.get(row.id)
                    : undefined
              }
              numberLocked={!canWriteNumbers(key)}
              onUseSuggestion={() => {
                const number = suggestions.get(row.id);
                if (number) edit(row.id, "catalogNumber", number);
              }}
              blocked={publishBlocker(row, rows, suppressed)}
              suppressed={isSuppressed(row, suppressed)}
              busy={publishOff}
              publishing={publishing?.rowId === row.id ? publishing.step : null}
              usedIn={usedIn ? usedIn.get(cardRecordId(row)) ?? [] : null}
              defaultEngineer={userName}
              materials={materials}
              engineers={engineers}
              onEdit={(field, value) => edit(row.id, field, value)}
              onPublish={() => openPublish(row.id)}
              onMenu={(x, y) => setMenu({ rowId: row.id, x, y })}
            />
          ))}
          {shown.length === 0 && <p className="ps-empty">{t("noMatch")}</p>}
        </div>
      )}

      {menu && menuRow && (
        <div
          className="context-menu ps-menu"
          role="menu"
          style={{ top: Math.min(menu.y, window.innerHeight - 200), left: Math.max(4, Math.min(menu.x, window.innerWidth - 230)) }}
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem
            label={t("menuPublish")}
            disabled={publishOff || !!publishBlocker(menuRow, rows, suppressed) || cardStatus(menuRow, factsOf(menuRow)) === "current"}
            hint={publishBlocker(menuRow, rows, suppressed) ?? undefined}
            onClick={() => {
              setMenu(null);
              openPublish(menuRow.id);
            }}
          />
          <MenuItem
            label={isSuppressed(menuRow, suppressed) ? t("menuUnsuppress") : t("menuSuppress")}
            disabled={busy || suppressed === null}
            hint={
              suppressed === null
                ? t("suppressUnavailable")
                : isSuppressed(menuRow, suppressed)
                  ? t("unsuppressHint")
                  : t("suppressHint")
            }
            onClick={() => {
              setMenu(null);
              toggleSuppressed(menuRow);
            }}
          />
          <MenuItem
            label={t("undoEdits")}
            disabled={busy || isLockedRow(menuRow) || !hasOwnEdits(menuRow)}
            onClick={() => {
              setMenu(null);
              revert(menuRow.id);
            }}
          />
          <MenuItem
            label={t("copyNumber")}
            disabled={!String(menuRow.catalogNumber ?? "").trim()}
            onClick={() => {
              setMenu(null);
              copy(String(menuRow.catalogNumber).trim(), t("numberCopied"), t("numberCopyFailed"));
            }}
          />
          <MenuItem
            label={t("openWebsite")}
            disabled={menuRow.source !== "db"}
            hint={menuRow.source !== "db" ? t("notPublishedYet") : undefined}
            onClick={() => {
              setMenu(null);
              openExternal(partPageUrl(cardRecordId(menuRow)));
            }}
          />
          <MenuItem
            label={t("copyOnshapeLink")}
            onClick={() => {
              setMenu(null);
              copy(onshapeLink(menuRow), t("linkCopied"), t("linkCopyFailed"));
            }}
          />
        </div>
      )}

      {bulk && (
        <PublishAllModal
          plan={bulk.plan}
          factsOf={factsOf}
          checks={bulk.checks}
          held={bulk.checking ? null : heldBack(bulk.plan, bulk.warned, problems)}
          parts={bulk.parts}
          checking={bulk.checking}
          run={bulk.run}
          results={bulk.results}
          onCancel={() => !bulk.run && setBulk(null)}
          onPublish={(onlyReady) => void doPublishAll(onlyReady)}
          onStop={() => {
            stopAll.current = true;
            setBulk((b) => (b?.run ? { ...b, run: { ...b.run, stopping: true } } : b));
          }}
        />
      )}

      {numNumOpen && numNumAllowed && (
        <NumNumDialog rows={numNumRows} top={numNumTop} studio onApply={applyNumNum} onCancel={() => setNumNumOpen(false)} />
      )}
      {confirm && confirmRow && (
        <PublishPartModal
          row={confirmRow}
          facts={factsOf(confirmRow)}
          usedIn={usedIn ? usedIn.get(cardRecordId(confirmRow)) ?? [] : null}
          checks={confirm.checks}
          checking={confirm.checking}
          publishing={publishing?.rowId === confirmRow.id ? publishing.step : null}
          error={confirm.error}
          onCancel={() => !publishing && setConfirm(null)}
          onPublish={() => void doPublish()}
        />
      )}
    </div>
  );
}

/** Edits made in this panel (not values Onshape changed since the last publish). */
function hasOwnEdits(row: AssemblyBomRow): boolean {
  const loaded = (row.loaded ?? {}) as Record<string, unknown>;
  const now = row as unknown as Record<string, unknown>;
  return Object.keys(loaded).some((k) => String(loaded[k] ?? "") !== String(now[k] ?? ""));
}

/** Copies the text, then says `done` (or `failed`). */
function copy(text: string, done: string, failed: string) {
  navigator.clipboard.writeText(text).then(
    () => showToast(done),
    () => showToast(failed)
  );
}

function MenuItem({ label, onClick, disabled, hint }: { label: string; onClick: () => void; disabled?: boolean; hint?: string }) {
  return (
    <button type="button" role="menuitem" disabled={disabled} title={hint} onClick={onClick}>
      {label}
    </button>
  );
}
