/**
 * A BOM's assembly tree as a diagram, from the database (the diagram itself
 * and its controls: AssemblyTreeView, shared with the extension panel's Tree
 * mode). Boxes link to their BOM pages.
 *
 * Route /bom/:bomId/tree (the BOM page's "Tree diagram" button).
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ErrorBanner from "../../components/ErrorBanner";
import { useDocumentTitle } from "../../components/useDocumentTitle";
import { loadBomTree, type BomTree } from "../../util/bomTree";
import { useThemeClasses } from "../../util/misc/useThemeClasses";
import { treeInputFromBomTree } from "./assemblyTreeLayout";
import AssemblyTreeView from "./AssemblyTreeView";

/** A BOM page's address (HashRouter). */
const bomHref = (id: string) => `#/bom/${encodeURIComponent(id)}`;

export default function AssemblyTreePage() {
  const { bomId = "" } = useParams();
  const theme = useThemeClasses();
  const [tree, setTree] = useState<BomTree | null>(null);
  const [error, setError] = useState<string | null>(null);

  useDocumentTitle(tree ? `Tree: ${tree.root.catalogNumber || tree.root.name || bomId}` : null);

  useEffect(() => {
    let cancelled = false;
    loadBomTree(bomId)
      .then((t) => { if (!cancelled) setTree(t); })
      .catch((err) => { if (!cancelled) setError(err?.message || String(err)); });
    return () => {
      cancelled = true;
    };
  }, [bomId]);

  const input = useMemo(() => (tree ? treeInputFromBomTree(tree) : null), [tree]);
  const number = tree?.root.catalogNumber || "";
  const name = tree?.root.name && tree.root.name !== number ? tree.root.name : "";

  return (
    <div className={`min-h-screen p-4 sm:p-6 ${theme.page}`}>
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tree ? number || name || bomId : "Assembly tree"}</h1>
          {tree && (
            <p className={`text-xs ${theme.textMuted}`}>
              {name ? `${name} · ` : ""}
              <Link to={`/bom/${encodeURIComponent(bomId)}`} className="underline">BOM table</Link>
            </p>
          )}
        </div>

        {error && <ErrorBanner title="Couldn't load the assembly tree">{error}</ErrorBanner>}
        {!tree && !error && <p className={theme.textMuted}>Loading…</p>}

        {input && (
          <AssemblyTreeView
            input={input}
            printTitle={`${[number, name].filter(Boolean).join(" ") || bomId} - assembly tree`}
            boxHref={bomHref}
            boxLinkHint="Open its BOM"
          />
        )}
      </div>
    </div>
  );
}
