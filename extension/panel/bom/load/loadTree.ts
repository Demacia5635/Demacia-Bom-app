/**
 * Loads the assembly tree from Onshape + the database and returns it (null
 * on failure). With `preferCache`, a saved copy is shown instead when there
 * is one, without contacting Onshape: opening an assembly doesn't reload it;
 * the Refresh button does. `lookupNumbers`: catalog numbers edited in the
 * panel, by row id (parts are looked up by them).
 *
 * Moved out of BomPage.tsx unchanged: the page hands it its refs and setters.
 */
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ApiError } from "../../../../shared/util/api/ApiService";
import type { BomModel } from "../../../../shared/util/misc/models";
import { getOnshapeElementMetadata, type OnshapeKey } from "../api/bomApi";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { assemblyKeyId } from "../models/onshapeKeys";
import { takeSavedEngineer } from "../rows/rowRules";
import { markMirroredBought } from "../rows/mirrorCopies";
import { markVendorPurchased } from "../rows/vendorPurchased";
import { beginImageVersionCheck, cancelImageVersionCheck, setImageVersions } from "../../onshape/imageCache";
import { errorCodeOf, reportOperation, setTelemetryAssembly, withOperation } from "../../telemetry/telemetry";
import { showToast } from "../../toasts/toastStore";
import { tLoad } from "../../i18n/texts/load";
import { computeImageVersions, computeModelVersions, partFilesVersion, type ModelVersions } from "./modelVersions";
import type { OnshapeBomTable } from "./onshapeBom";
import { rootBomSummary, type LoadedTree } from "./onshapeSession";
import { isSavedSizeStale } from "./partSize";
import { createCachedSources, createLimiter, LOAD_CANCELLED } from "./requestPool";
import { readTreeCache, treeCacheKey, writeTreeCache } from "./treeCache";
import { applyCardDrafts } from "../rows/cardDrafts";
import { assemblyNameOf, expandTree, prefetchTree, REFRESH_CONCURRENCY, resolveBomNode, withTopPartNumber } from "./treeLoader";

type Setter<T> = Dispatch<SetStateAction<T>>;

/** What a load reads and updates on the page. */
interface TreeLoad {
  loadSeqRef: MutableRefObject<number>;
  mountedRef: MutableRefObject<boolean>;
  treeSavedAtRef: MutableRefObject<number>;
  rootKey: OnshapeKey | null;
  server: string | null;
  restartChangeWatch: () => void;
  clearHistory: () => void;
  setCachedAt: Setter<number | null>;
  setError: Setter<ApiError | null>;
  setLoadProgress: Setter<{ done: number; total: number; current: string } | null>;
  setLoadedAt: Setter<number | null>;
  setLoading: Setter<boolean>;
  setPublishError: Setter<string | null>;
  setRootBomDB: Setter<BomModel | null>;
  setRootIsPublished: Setter<boolean>;
  setRootOnshapeBom: Setter<OnshapeBomTable | null>;
  setRows: Setter<AssemblyBomRow[]>;
}

export interface LoadTreeOptions {
  preferCache?: boolean;
  lookupNumbers?: ReadonlyMap<string, string>;
}

export async function loadTree(options: LoadTreeOptions, page: TreeLoad): Promise<LoadedTree | null> {
  const {
    loadSeqRef,
    mountedRef,
    treeSavedAtRef,
    rootKey,
    server,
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
  } = page;
  if (!rootKey) return null;
  const loadId = ++loadSeqRef.current;
  const stale = () => !mountedRef.current || loadSeqRef.current !== loadId;

  setLoading(true);
  setError(null);
  setPublishError(null);
  setLoadProgress(null);
  // Row images wait for the model-change check before rendering (imageCache.ts).
  beginImageVersionCheck();

  const cacheKey = treeCacheKey(rootKey);
  if (options.preferCache) {
    const cached = readTreeCache(cacheKey);
    if (cached) {
      // Copies saved before the engineer came from the database only: take its engineer.
      // Part Studio card edits made since the copy was saved come back on top (cardDrafts.ts).
      setRows(applyCardDrafts(cached.rows.map(takeSavedEngineer), cached.savedAt));
      setRootBomDB(cached.rootBomDB);
      setRootIsPublished(Boolean(cached.rootBomDB));
      setRootOnshapeBom(
        cached.rootBom ? ({ ...cached.rootBom, headers: [], items: [] } as OnshapeBomTable) : null
      );
      setCachedAt(cached.savedAt);
      setLoadedAt(cached.savedAt);
      restartChangeWatch();
      clearHistory();
      setTelemetryAssembly(assemblyNameOf(cached.rootBom) || cached.rootBomDB?.name || "", rootKey.documentID, rootKey.elementID);
      treeSavedAtRef.current = cached.savedAt;
      setLoading(false);
      // Images of unchanged models come from the image store; only changed ones render.
      void withOperation("Check for model changes", () =>
        computeImageVersions(cached.rows, createLimiter(REFRESH_CONCURRENCY, stale))
      ).then(
        (versions) => {
          if (!stale()) setImageVersions(versions);
        },
        () => {
          if (!stale()) cancelImageVersionCheck();
        }
      );
      return null;
    }
  }

  // A load from Onshape is one "Refresh BOM" operation on the footprint page (/tele).
  return withOperation("Refresh BOM", async () => {
  // Requests run in parallel (at most REFRESH_CONCURRENCY at once) through a
  // per-load cache: a prefetch downloads everything ahead while the walk
  // below builds the rows in the same order as before.
  const limit = createLimiter(REFRESH_CONCURRENCY, stale);
  const src = createCachedSources(limit);


  const visitedBomIds = new Set<string>();
  const allRows: AssemblyBomRow[] = [];

  try {
    const { node: rootNode, dbBom } = await resolveBomNode(server, rootKey, null, 'root', undefined, src);
    if (stale()) throw LOAD_CANCELLED;
    // The top's own Part number isn't in its BOM: read from its properties when missing.
    if (rootNode.onshapeBom) rootNode.onshapeBom = await withTopPartNumber(rootNode.onshapeBom, () => limit(() => getOnshapeElementMetadata(rootKey)));
    if (stale()) throw LOAD_CANCELLED;
    // The server wouldn't look the top assembly up: it's shown from Onshape, but say so
    // (the header would otherwise just say it isn't in the database).
    if (rootNode.row.lookupProblem) {
      showToast(tLoad("lookupProblemTop", { problem: rootNode.row.lookupProblem }));
    }
    if (rootNode.onshapeBom) void prefetchTree(rootNode.onshapeBom, src);
    setTelemetryAssembly(assemblyNameOf(rootNode.onshapeBom) || dbBom?.name || "", rootKey.documentID, rootKey.elementID);
    visitedBomIds.add(assemblyKeyId(rootKey));

    // The root BOM is multi-level, so its item count covers the whole tree
    // (an estimate: repeated sub-assemblies are resolved only once).
    const total = rootNode.onshapeBom?.items?.length ?? 0;
    setLoadProgress({ done: 0, total, current: "" });

    await expandTree(rootNode, true, {
      server: server,
      src,
      rootBomDB: dbBom,
      visited: visitedBomIds,
      out: allRows,
      onItem: (name) => setLoadProgress({ done: allRows.length, total, current: name }),
      lookupNumbers: options.lookupNumbers,
    }, new Set([assemblyKeyId(rootKey)]));
    // A refresh discards unpublished edits (handleRefresh asks first).
    // Current model versions (one request per document): which row images
    // changed since they were stored, and which saved sizes are out of date.
    const modelVersions = await computeModelVersions(allRows, limit).catch(
      (): ModelVersions => ({ byRow: new Map(), tree: null })
    );
    // Vendor items are marked Purchased (the user's rule, 2026-12-22), then mirrored copies of bought
    // items Standard (2026-12-13): unpublished changes, so a vendor part's mirrored copy is Standard too.
    // Then Part Studio card edits not published yet (cardDrafts.ts).
    const freshRows = applyCardDrafts(markMirroredBought(
      markVendorPurchased(
        allRows.map((r) => (isSavedSizeStale(r, partFilesVersion(r, modelVersions)) ? { ...r, size: undefined, sizeVersion: undefined } : r))
      )
    ));
    const imageVersions = await computeImageVersions(freshRows, limit, modelVersions).catch(() => new Map<string, string>());
    if (stale()) throw LOAD_CANCELLED;
    setImageVersions(imageVersions);
    // The new top assembly is shown together with its rows, so a load that
    // fails halfway leaves the previous tree on screen as it was.
    setRootBomDB(dbBom);
    setRootIsPublished(Boolean(dbBom));
    setRootOnshapeBom(rootNode.onshapeBom ?? null);
    setRows(freshRows);
    setCachedAt(null);
    treeSavedAtRef.current = Date.now();
    setLoadedAt(treeSavedAtRef.current);
    restartChangeWatch(); // these models are the new starting point
    clearHistory();
    writeTreeCache(cacheKey, {
      rows: freshRows,
      rootBomDB: dbBom,
      rootBom: rootBomSummary(rootNode.onshapeBom),
    });
    return { rows: freshRows, rootBomDB: dbBom, rootOnshapeBom: rootNode.onshapeBom ?? null };
  } catch (err: any) {
    // A replaced load just stops: the newer load (or page) owns the screen and the image check.
    if (stale()) {
      reportOperation({ failed: true, errorCode: "CANCELLED", error: "Replaced by a newer load" });
      return null;
    }
    reportOperation({ failed: true, errorCode: errorCodeOf(err), error: String((err as ApiError)?.message ?? err) });
    setError(err as ApiError);
    cancelImageVersionCheck(); // don't keep images waiting for a check that won't come
    return null;
  } finally {
    if (!stale()) setLoading(false);
  }
  });
}
