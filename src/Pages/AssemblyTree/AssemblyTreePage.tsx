/**
 * A BOM's assembly tree as a diagram (draft): assemblies as boxes joined by
 * connectors, parts as labels hanging off lines (assemblyTreeLayout.ts, which
 * copies the reference drawing's shape). Styled like the extension panel (the
 * shared Table's colours, css/table.css), light or dark with the site.
 * Checkboxes: hide standard parts, long names, assembly and part images
 * (remembered per browser).
 *
 * Route /bom/:bomId/tree - hidden for now (nothing links here yet).
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { AuthenticatedImage } from "../../components/AuthenticatedImage";
import ErrorBanner from "../../components/ErrorBanner";
import ImageLightbox from "../../components/ImageLightbox";
import { useDocumentTitle } from "../../components/useDocumentTitle";
import { loadBomTree, type BomTree } from "../../util/bomTree";
import { useThemeClasses } from "../../util/misc/useThemeClasses";
import {
  BOX_IMAGE,
  BOX_IMAGE_GAP,
  BOX_PAD_X,
  layoutTree,
  PART_IMAGE,
  PART_IMAGE_GAP,
  quantityText,
  type TextKind,
} from "./assemblyTreeLayout";
import "./assemblyTree.css";
import { printAssemblyTree } from "./printTree";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
const PAD = 24;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

/** The checkboxes, remembered per browser. */
interface TreeSettings {
  hidePurchased: boolean;
  longNames: boolean;
  assemblyImages: boolean;
  partImages: boolean;
}
const SETTINGS_KEY = "demacia-bom:assembly-tree";
const DEFAULT_SETTINGS: TreeSettings = { hidePurchased: true, longNames: false, assemblyImages: false, partImages: false };
const SETTING_LABELS: [keyof TreeSettings, string][] = [
  ["hidePurchased", "Hide standard parts"],
  ["longNames", "Long names"],
  ["assemblyImages", "Assembly images"],
  ["partImages", "Part images"],
];

function readSettings(): TreeSettings {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") as Partial<Record<keyof TreeSettings, unknown>>;
    for (const [key] of SETTING_LABELS) {
      const value = saved?.[key];
      if (typeof value === "boolean") out[key] = value;
    }
  } catch {
    // Unreadable or blocked storage: the defaults.
  }
  return out;
}

/** The fonts of assemblyTree.css, to measure text as it's drawn. */
const FONT_STACK = `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
const FONTS: Record<TextKind, string> = {
  boxNumber: `600 13.6px ${FONT_STACK}`,
  boxName: `400 11.52px ${FONT_STACK}`,
  partNumber: `600 12px ${FONT_STACK}`,
  partName: `400 12px ${FONT_STACK}`,
  qty: `400 12px ${FONT_STACK}`,
};
let measureCanvas: HTMLCanvasElement | null = null;
function measureText(text: string, kind: TextKind): number {
  measureCanvas ??= document.createElement("canvas");
  const ctx = measureCanvas.getContext("2d");
  if (!ctx) return text.length * 7;
  ctx.font = FONTS[kind];
  return ctx.measureText(text).width;
}

export default function AssemblyTreePage() {
  const { bomId = "" } = useParams();
  const theme = useThemeClasses();
  const [tree, setTree] = useState<BomTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<TreeSettings>(readSettings);
  const [zoom, setZoom] = useState<number | null>(null); // null: fit the width on load
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  useDocumentTitle(tree ? `Tree: ${tree.root.catalogNumber || tree.root.name || bomId}` : null);

  const setSetting = (key: keyof TreeSettings, value: boolean) => {
    setSettings((s) => {
      const next = { ...s, [key]: value };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Blocked storage: just not remembered.
      }
      return next;
    });
  };

  useEffect(() => {
    let cancelled = false;
    loadBomTree(bomId)
      .then((t) => { if (!cancelled) setTree(t); })
      .catch((err) => { if (!cancelled) setError(err?.message || String(err)); });
    return () => {
      cancelled = true;
    };
  }, [bomId]);

  const layout = useMemo(() => (tree ? layoutTree(tree, { ...settings, measure: measureText }) : null), [tree, settings]);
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
    if (e.button !== 0 || (e.target as HTMLElement).closest("a, .assembly-tree-image")) return;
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

  // Every image shown, in drawing order, for the viewer's ← / →.
  const shownImages = useMemo(
    () => [...new Set([...(layout?.boxes ?? []), ...(layout?.parts ?? [])].map((x) => x.imageSrc).filter(Boolean))],
    [layout]
  );
  // A click on an image enlarges it, without following its box's link.
  const enlarge = (e: ReactMouseEvent, src: string) => {
    e.preventDefault();
    e.stopPropagation();
    setEnlarged(src);
  };

  const partCount = layout?.parts.length ?? 0;
  const assemblyCount = layout?.boxes.length ?? 0;

  // The diagram as shown (same checkboxes) on one page, printed or saved as a PDF.
  const print = async () => {
    if (!tree || !canvasRef.current) return;
    setPrinting(true);
    setPrintError(null);
    try {
      const number = tree.root.catalogNumber || "";
      const name = tree.root.name && tree.root.name !== number ? tree.root.name : "";
      await printAssemblyTree({
        canvas: canvasRef.current,
        width,
        height,
        title: `${[number, name].filter(Boolean).join(" ") || bomId} - assembly tree`,
        subtitle: `${assemblyCount} assemblies, ${partCount} parts${settings.hidePurchased ? " (standard parts hidden)" : ""} · ${new Date().toLocaleDateString("en-GB")}`,
      });
    } catch (err: any) {
      setPrintError(err?.message || String(err));
    } finally {
      setPrinting(false);
    }
  };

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
                {assemblyCount} assemblies, {partCount} parts{settings.hidePurchased ? " (standard parts hidden)" : ""} ·{" "}
                <Link to={`/bom/${encodeURIComponent(bomId)}`} className="underline">BOM table</Link>
              </p>
            )}
          </div>
          {layout && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {SETTING_LABELS.map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5 mr-2 cursor-pointer select-none">
                  <input type="checkbox" checked={settings[key]} onChange={(e) => setSetting(key, e.target.checked)} />
                  {label}
                </label>
              ))}
              <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale / 1.25))} aria-label="Zoom out">−</button>
              <span className="w-10 text-center tabular-nums">{Math.round(scale * 100)}%</span>
              <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale * 1.25))} aria-label="Zoom in">+</button>
              <button type="button" className="tree-btn" onClick={() => setZoom(fitZoom())}>Fit</button>
              <button type="button" className="tree-btn" onClick={() => setZoom(1)}>100%</button>
              <button
                type="button"
                onClick={print}
                disabled={printing}
                title="Print the tree as shown on one page, or choose Save as PDF in the print window"
                className="ml-1 px-3 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md font-semibold"
              >
                {printing ? "Preparing…" : "Print / PDF"}
              </button>
            </div>
          )}
        </div>

        <ImageLightbox src={enlarged} images={shownImages} onClose={() => setEnlarged(null)} />
        {printError && <ErrorBanner onDismiss={() => setPrintError(null)}>Couldn't print the assembly tree: {printError}</ErrorBanner>}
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
              <div ref={canvasRef} className="assembly-tree-canvas" style={{ width, height, transform: `scale(${scale})` }}>
                <svg className="assembly-tree-lines" width={width} height={height} aria-hidden="true">
                  {layout.lines.map(([x1, y1, x2, y2], i) => (
                    <line key={i} x1={x1 + PAD} y1={y1 + PAD} x2={x2 + PAD} y2={y2 + PAD} />
                  ))}
                </svg>
                {layout.boxes.map((b) => {
                  const props = {
                    className: `assembly-tree-box${b.root ? " is-root" : ""}${b.bought ? " is-bought" : ""}${b.missing ? " is-missing" : ""}`,
                    style: { left: b.x + PAD, top: b.y + PAD, width: b.w, height: b.h, padding: `4px ${BOX_PAD_X}px`, gap: BOX_IMAGE_GAP },
                    title: [b.catalogNumber, b.name, b.bought ? "Bought whole" : "", b.missing ? "Not in the database" : "Open its BOM"]
                      .filter(Boolean)
                      .join("\n"),
                  };
                  const content = (
                    <>
                    <span className="assembly-tree-box-text">
                      <span className="assembly-tree-number">
                        {b.catalogNumber || b.name || "No catalog #"}
                        {b.quantity > 1 && <span className="assembly-tree-qty"> {quantityText(b.quantity)}</span>}
                      </span>
                      {b.catalogNumber && b.name && <span className="assembly-tree-name">{b.name}</span>}
                      {b.missing && <span className="assembly-tree-name">Not in the database</span>}
                    </span>
                    {b.imageSrc && (
                      <span
                        className="assembly-tree-image"
                        style={{ width: BOX_IMAGE, height: BOX_IMAGE }}
                        title="Click to enlarge image"
                        onClick={(e) => enlarge(e, b.imageSrc)}
                      >
                        <AuthenticatedImage src={b.imageSrc} alt="" loading="lazy" draggable={false} />
                      </span>
                    )}
                    </>
                  );
                  // A missing assembly has no BOM page to open.
                  return b.missing ? (
                    <div key={b.key} {...props}>{content}</div>
                  ) : (
                    <Link key={b.key} to={`/bom/${encodeURIComponent(b.bomId)}`} draggable={false} {...props}>{content}</Link>
                  );
                })}
                {layout.parts.map((p) => (
                  <div
                    key={p.key}
                    className={`assembly-tree-part${p.purchased ? " is-purchased" : ""}`}
                    style={{ left: p.x + PAD, top: p.y + PAD, height: p.h }}
                    title={[p.catalogNumber, p.name, quantityText(p.quantity)].filter(Boolean).join("  ")}
                  >
                    <span className="assembly-tree-part-text" style={{ width: p.w }}>
                      {p.catalogNumber && <span className="assembly-tree-number">{p.catalogNumber}</span>}
                      {p.name && <span className="assembly-tree-name">{p.name}</span>}
                      {p.quantity > 1 && <span className="assembly-tree-qty">{quantityText(p.quantity)}</span>}
                    </span>
                    {p.imageSrc && (
                      <span
                        className="assembly-tree-image"
                        style={{ width: PART_IMAGE, height: PART_IMAGE, marginLeft: PART_IMAGE_GAP }}
                        title="Click to enlarge image"
                        onClick={(e) => enlarge(e, p.imageSrc)}
                      >
                        <AuthenticatedImage src={p.imageSrc} alt="" loading="lazy" draggable={false} />
                      </span>
                    )}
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
