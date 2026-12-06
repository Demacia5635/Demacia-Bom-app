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
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { loadBomTree, type BomTree } from "../../../shared/util/bom/bomTree";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { treeInputFromBomTree } from "../../../shared/tree/assemblyTreeLayout";
import AssemblyTreeView from "../../../shared/tree/AssemblyTreeView";
import { isolate } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";

/** A BOM page's address (HashRouter). */
const bomHref = (id: string) => `#/bom/${encodeURIComponent(id)}`;

export default function AssemblyTreePage() {
  const t = strings.useT();
  const { bomId = "" } = useParams();
  const theme = useThemeClasses();
  const [tree, setTree] = useState<BomTree | null>(null);
  const [error, setError] = useState<unknown>(null);

  useDocumentTitle(tree ? t("treeDocTitle", { name: isolate(tree.root.catalogNumber || tree.root.name || bomId) }) : null);

  useEffect(() => {
    let cancelled = false;
    loadBomTree(bomId)
      .then((loaded) => { if (!cancelled) setTree(loaded); })
      .catch((err) => { if (!cancelled) setError(err); });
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
          <h1 className="text-2xl font-bold tracking-tight">{tree ? <bdi>{number || name || bomId}</bdi> : t("assemblyTree")}</h1>
          {tree && (
            <p className={`text-xs ${theme.textMuted}`}>
              {name ? <><bdi>{name}</bdi> · </> : ""}
              <Link to={`/bom/${encodeURIComponent(bomId)}`} className="underline">{t("bomTable")}</Link>
            </p>
          )}
        </div>

        {error != null && <ErrorBanner title={t("treeLoadFailed")} error={error} />}
        {!tree && !error && <p className={theme.textMuted}>{t("loading")}</p>}

        {input && (
          <AssemblyTreeView
            input={input}
            boxHref={bomHref}
            boxLinkHint={t("openItsBom")}
          />
        )}
      </div>
    </div>
  );
}
