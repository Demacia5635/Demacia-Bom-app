/**
 * A BOM's assembly tree as a diagram (draft): assemblies as boxes joined by
 * connectors, parts as labels hanging off a line under their assembly
 * (assemblyTreeLayout.ts). Styled like the extension panel (the shared
 * Table's colours, css/table.css), light or dark with the site.
 *
 * Route /bom/:bomId/tree - hidden for now (nothing links here yet).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useParams } from "react-router-dom";
import ErrorBanner from "../../components/ErrorBanner";
import { useDocumentTitle } from "../../components/useDocumentTitle";
import { loadBomTree, type BomTree } from "../../util/bomTree";
import { useThemeClasses } from "../../util/misc/useThemeClasses";
import { BOX_H, BOX_W, layoutTree, PART_ROW, PART_W } from "./assemblyTreeLayout";
import "./assemblyTree.css";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
const PAD = 24;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

export default function AssemblyTreePage() {
  const { bomId = "" } = useParams();
  const theme = useThemeClasses();
  const [tree, setTree] = useState<BomTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidePurchased, setHidePurchased] = useState(true);
  const [zoom, setZoom] = useState<number | null>(null); // null: fit the width on load
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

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

  const layout = useMemo(() => (tree ? layoutTree(tree, { hidePurchased }) : null), [tree, hidePurchased]);
  const width = (layout?.width ?? 0) + 2 * PAD;
  const height = (layout?.height ?? 0) + 2 * PAD;

  const fitZoom = () => {
    const available = viewport.current?.clientWidth ?? width;
    return clampZoom(Math.min(1, available / width));
  };
  // The first view fits the width (not past 100%).
  useEffect(() => {
    if (layout && zoom === null) setZoom(fitZoom());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
  const scale = zoom ?? 1;

  // Ctrl + wheel zooms (the page scrolls otherwise).
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) => clampZoom((z ?? 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [layout]);

  // Dragging the background pans (boxes stay clickable).
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("a")) return;
    const el = viewport.current;
    if (!el) return;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = viewport.current;
    if (!drag.current || !el) return;
    el.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
    el.scrollTop = drag.current.top - (e.clientY - drag.current.y);
  };
  const endDrag = () => {
    drag.current = null;
  };

  const partCount = layout?.parts.length ?? 0;
  const assemblyCount = layout?.boxes.length ?? 0;

  return (
    <div className={`min-h-screen p-4 sm:p-6 ${theme.page}`}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {tree ? tree.root.catalogNumber || tree.root.name || bomId : "Assembly tree"}
            </h1>
            {tree && (
              <p className={`text-xs ${theme.textMuted}`}>
                {tree.root.name && tree.root.name !== tree.root.catalogNumber ? `${tree.root.name} · ` : ""}
                {assemblyCount} assemblies, {partCount} parts{hidePurchased ? " (standard parts hidden)" : ""} ·{" "}
                <Link to={`/bom/${encodeURIComponent(bomId)}`} className="underline">BOM table</Link>
              </p>
            )}
          </div>
          {layout && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 mr-2 cursor-pointer select-none">
                <input type="checkbox" checked={hidePurchased} onChange={(e) => setHidePurchased(e.target.checked)} />
                Hide standard parts
              </label>
              <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale / 1.25))} aria-label="Zoom out">−</button>
              <span className="w-10 text-center tabular-nums">{Math.round(scale * 100)}%</span>
              <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale * 1.25))} aria-label="Zoom in">+</button>
              <button type="button" className="tree-btn" onClick={() => setZoom(fitZoom())}>Fit</button>
              <button type="button" className="tree-btn" onClick={() => setZoom(1)}>100%</button>
            </div>
          )}
        </div>

        {error && <ErrorBanner title="Couldn't load the assembly tree">{error}</ErrorBanner>}
        {!tree && !error && <p className={theme.textMuted}>Loading…</p>}

        {layout && (
          <div
            ref={viewport}
            className="table-theme-vars assembly-tree-viewport"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div style={{ width: width * scale, height: height * scale }}>
              <div className="assembly-tree-canvas" style={{ width, height, transform: `scale(${scale})` }}>
                <svg className="assembly-tree-lines" width={width} height={height} aria-hidden="true">
                  {layout.lines.map(([x1, y1, x2, y2], i) => (
                    <line key={i} x1={x1 + PAD} y1={y1 + PAD} x2={x2 + PAD} y2={y2 + PAD} />
                  ))}
                </svg>
                {layout.boxes.map((b) => (
                  <Link
                    key={b.key}
                    to={`/bom/${encodeURIComponent(b.bomId)}`}
                    className={`assembly-tree-box${b.root ? " is-root" : ""}${b.bought ? " is-bought" : ""}${b.missing ? " is-missing" : ""}`}
                    style={{ left: b.x + PAD, top: b.y + PAD, width: BOX_W, height: BOX_H }}
                    title={[b.catalogNumber, b.name, b.bought ? "Bought whole" : "", b.missing ? "Not in the database" : ""].filter(Boolean).join("\n")}
                    draggable={false}
                  >
                    <span className="assembly-tree-number">
                      {b.catalogNumber || b.name || "No catalog #"}
                      {b.quantity > 1 && <span className="assembly-tree-qty"> ×{b.quantity}</span>}
                    </span>
                    {b.catalogNumber && b.name && <span className="assembly-tree-name">{b.name}</span>}
                    {b.missing && <span className="assembly-tree-name">Not in the database</span>}
                  </Link>
                ))}
                {layout.parts.map((p) => (
                  <div
                    key={p.key}
                    className={`assembly-tree-part${p.purchased ? " is-purchased" : ""}`}
                    style={{ left: p.x + PAD, top: p.y + PAD, width: PART_W, height: PART_ROW }}
                    title={[p.catalogNumber, p.name, p.quantity > 1 ? `×${p.quantity}` : ""].filter(Boolean).join("  ")}
                  >
                    {p.catalogNumber && <span className="assembly-tree-number">{p.catalogNumber}</span>}
                    {p.name && <span className="assembly-tree-name">{p.name}</span>}
                    {p.quantity > 1 && <span className="assembly-tree-qty">×{p.quantity}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
