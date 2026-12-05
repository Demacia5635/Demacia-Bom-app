import { useEffect, useState } from "react";
import { documentMicroversionReader, readGeometryHash } from "../load/geometryHash";
import { computeModelVersions, partFilesVersion, type ModelVersions } from "../load/modelVersions";
import { createLimiter } from "../load/requestPool";
import { REFRESH_CONCURRENCY } from "../load/treeLoader";
import { distinctRows } from "../publish/publishPlan";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { hasNoRevision } from "../rows/rowRules";

/**
 * Parts' shapes read when the Publish dialog opens, for their Revision lines
 * (the revision goes up only when the shape changes): only parts with a
 * saved fingerprint whose Part Studio changed since their files were saved.
 * null while reading. Publish reads them again itself.
 */
export function usePublishShapes(publishReady: boolean, currentRows: () => AssemblyBomRow[]) {
const [publishShapes, setPublishShapes] = useState<Map<string, string> | null>(null);
/** How far the shapes check is (for the checking box): null until it knows how many. */
const [shapesProgress, setShapesProgress] = useState<{ done: number; total: number } | null>(null);
useEffect(() => {
  if (!publishReady) return;
  let cancelled = false;
  void (async () => {
    await Promise.resolve(); // not synchronously in the effect
    if (!cancelled) setShapesProgress(null);
    const rowsNow = distinctRows(currentRows()).filter(
      (r) => !r.isAssembly && r.source === "db" && !hasNoRevision(r) && !!r.saved?.geometryHash
    );
    const shapes = new Map<string, string>();
    if (rowsNow.length > 0) {
      const limit = createLimiter(REFRESH_CONCURRENCY, () => cancelled);
      const versions = await computeModelVersions(rowsNow, limit).catch((): ModelVersions => ({ byRow: new Map(), tree: null }));
      const changed = rowsNow.filter((r) => {
        const version = partFilesVersion(r, versions);
        return !version || r.saved?.filesModelVersion !== version;
      });
      const at = documentMicroversionReader();
      let done = 0;
      if (!cancelled) setShapesProgress({ done, total: changed.length });
      await Promise.all(
        changed.map((r) =>
          limit(() => readGeometryHash(r, at))
            .then((hash) => {
              if (hash) shapes.set(r.id, hash);
            })
            .catch(() => {}) // unknown: no Revision line
            .finally(() => {
              done++;
              if (!cancelled) setShapesProgress({ done, total: changed.length });
            })
        )
      );
    }
    if (!cancelled) setPublishShapes(shapes);
  })();
  return () => {
    cancelled = true;
  };
}, [publishReady, currentRows]);
  return { publishShapes, setPublishShapes, shapesProgress };
}
