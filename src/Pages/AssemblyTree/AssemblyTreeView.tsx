/**
 * The assembly tree diagram with its controls, for the website's tree page
 * (from the database) and the extension panel's Tree mode (from the Onshape
 * BOM it loaded): assemblies as boxes joined by connectors, parts as labels
 * hanging off lines (assemblyTreeLayout.ts, which copies the reference
 * drawing's shape). Colours come from the shared Table's theme variables
 * (css/table.css), so it looks like the panel, light or dark.
 * Checkboxes: hide standard parts, long names, assembly and part images
 * (remembered per browser); zoom (−/+/Fit/100%, Ctrl+wheel), drag to pan,
 * a click on an image enlarges it, Print / PDF puts it on one page.
 * No router needed: box links are plain hrefs.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { AuthenticatedImage } from "../../components/AuthenticatedImage";
import ErrorBanner from "../../components/ErrorBanner";
import ImageLightbox from "../../components/ImageLightbox";
import {
  BOX_IMAGE,
  BOX_IMAGE_GAP,
  BOX_PAD_X,
  layoutTreeInput,
  PART_IMAGE,
  PART_IMAGE_GAP,
  quantityText,
  type TextKind,
  type TreeInput,
} from "./assemblyTreeLayout";
import "./assemblyTree.css";
import { printAssemblyTree } from "./printTree";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
const PAD = 24;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

/** The checkboxes, remembered per browser (the same ones on the website and in the panel). */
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

export interface AssemblyTreeViewProps {
  input: TreeInput;
  /** The printed page's heading (and the suggested PDF file name). */
  printTitle: string;
  /** Where an assembly's box links to; null (or no function): not a link. */
  boxHref?: (bomId: string) => string | null;
  /** What hovering a linked box says it does. */
  boxLinkHint?: string;
  /** Extra classes for the scrolling area (e.g. its height in the panel). */
  viewportClassName?: string;
}

export default function AssemblyTreeView({ input, printTitle, boxHref, boxLinkHint, viewportClassName = "" }: AssemblyTreeViewProps) {
  const [settings, setSettings] = useState<TreeSettings>(readSettings);
  const [zoom, setZoom] = useState<number | null>(null); // null: fit the width on load
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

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

  const layout = useMemo(() => layoutTreeInput(input, { ...settings, measure: measureText }), [input, settings]);
  const width = layout.width + 2 * PAD;
  const height = layout.height + 2 * PAD;

  const fitZoom = () => {
    const available = viewport.current?.clientWidth ?? width;
    // Rounded down, so the fitted tree never needs a sideways scroll.
    return clampZoom(Math.floor(Math.min(1, available / width) * 100) / 100);
  };
  // The first view fits the width (not past 100%).
  useEffect(() => {
    if (zoom === null) setZoom(fitZoom());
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
  }, []);

  // Dragging the background pans (boxes and images stay clickable).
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
    () => [...new Set([...layout.boxes, ...layout.parts].map((x) => x.imageSrc).filter(Boolean))],
    [layout]
  );
  // A click on an image enlarges it, without following its box's link.
  const enlarge = (e: ReactMouseEvent, src: string) => {
    e.preventDefault();
    e.stopPropagation();
    setEnlarged(src);
  };

  const counts = `${layout.boxes.length} assemblies, ${layout.parts.length} parts${settings.hidePurchased ? " (standard parts hidden)" : ""}`;

  // The diagram as shown (same checkboxes) on one page, printed or saved as a PDF.
  const print = async () => {
    if (!canvasRef.current) return;
    setPrinting(true);
    setPrintError(null);
    try {
      await printAssemblyTree({
        canvas: canvasRef.current,
        width,
        height,
        title: printTitle,
        subtitle: `${counts} · ${new Date().toLocaleDateString("en-GB")}`,
      });
    } catch (err: any) {
      setPrintError(err?.message || String(err));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="assembly-tree-view space-y-2">
      <div className="assembly-tree-controls flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        <span className="assembly-tree-counts mr-auto">{counts}</span>
        {SETTING_LABELS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5 mr-1 cursor-pointer select-none">
            <input type="checkbox" checked={settings[key]} onChange={(e) => setSetting(key, e.target.checked)} />
            {label}
          </label>
        ))}
        <span className="flex items-center gap-1">
          <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale / 1.25))} aria-label="Zoom out">−</button>
          <span className="w-10 text-center tabular-nums">{Math.round(scale * 100)}%</span>
          <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale * 1.25))} aria-label="Zoom in">+</button>
          <button type="button" className="tree-btn" onClick={() => setZoom(fitZoom())}>Fit</button>
          <button type="button" className="tree-btn" onClick={() => setZoom(1)}>100%</button>
        </span>
        <button
          type="button"
          onClick={print}
          disabled={printing}
          title="Print the tree as shown on one page, or choose Save as PDF in the print window"
          className="px-3 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md font-semibold"
        >
          {printing ? "Preparing…" : "Print / PDF"}
        </button>
      </div>

      <ImageLightbox src={enlarged} images={shownImages} onClose={() => setEnlarged(null)} />
      {printError && <ErrorBanner onDismiss={() => setPrintError(null)}>Couldn't print the assembly tree: {printError}</ErrorBanner>}

      <div
        ref={viewport}
        className={`table-theme-vars assembly-tree-viewport ${viewportClassName}`}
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
              const href = b.missing ? null : boxHref?.(b.bomId) ?? null;
              const props = {
                className: `assembly-tree-box${b.root ? " is-root" : ""}${b.bought ? " is-bought" : ""}${b.missing ? " is-missing" : ""}${href ? "" : " is-static"}`,
                style: { left: b.x + PAD, top: b.y + PAD, width: b.w, height: b.h, padding: `4px ${BOX_PAD_X}px`, gap: BOX_IMAGE_GAP },
                title: [b.catalogNumber, b.name, b.bought ? "Bought whole" : "", b.missing ? "Not in the database" : href ? boxLinkHint ?? "" : ""]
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
              return href ? (
                <a key={b.key} href={href} draggable={false} {...props}>{content}</a>
              ) : (
                <div key={b.key} {...props}>{content}</div>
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
    </div>
  );
}
