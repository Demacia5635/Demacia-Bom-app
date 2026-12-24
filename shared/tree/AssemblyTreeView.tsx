/**
 * The assembly tree diagram with its controls, for the website's tree page
 * (from the database) and the extension panel's Tree mode (from the Onshape
 * BOM it loaded): assemblies as boxes joined by connectors, parts as labels
 * hanging off lines (assemblyTreeLayout.ts, which copies the reference
 * drawing's shape). Colours come from the shared Table's theme variables
 * (shared/table/styles/table.css), so it looks like the panel, light or dark.
 * Checkboxes: hide standard parts, long names, assembly and part images
 * (remembered per browser); zoom (−/+/Fit/100%, Ctrl+wheel), drag to pan,
 * a click on an image enlarges it.
 * No router needed: box links are plain hrefs.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { AuthenticatedImage } from "../components/AuthenticatedImage";
import ImageLightbox from "../components/ImageLightbox";
import { strings } from "../components/components.strings";
import {
  BOX_IMAGE,
  BOX_IMAGE_GAP,
  BOX_PAD_X,
  BOX_PAD_Y,
  clampZoom,
  fitZoomFor,
  layoutTreeInput,
  PART_IMAGE,
  PART_IMAGE_GAP,
  quantityText,
  type TextKind,
  type TreeInput,
} from "./assemblyTreeLayout";
import { WarnIcon } from "../table/WarnIcon";
import "./assemblyTree.css";

const PAD = 24;



/** The checkboxes, remembered per browser (the same ones on the website and in the panel). */
interface TreeSettings {
  hidePurchased: boolean;
  longNames: boolean;
  assemblyImages: boolean;
  partImages: boolean;
}
const SETTINGS_KEY = "demacia-bom:assembly-tree";
const DEFAULT_SETTINGS: TreeSettings = { hidePurchased: true, longNames: false, assemblyImages: false, partImages: false };
const SETTING_LABELS: [keyof TreeSettings, "hideStandard" | "longNames" | "assemblyImages" | "partImages"][] = [
  ["hidePurchased", "hideStandard"],
  ["longNames", "longNames"],
  ["assemblyImages", "assemblyImages"],
  ["partImages", "partImages"],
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

interface AssemblyTreeViewProps {
  input: TreeInput;
  /** Where an assembly's box links to; null (or no function): not a link. */
  boxHref?: (bomId: string) => string | null;
  /** What hovering a linked box says it does. */
  boxLinkHint?: string;
  /** Extra classes for the scrolling area (e.g. its height in the panel). */
  viewportClassName?: string;
  /**
   * Shows one part or box (the ids of TreeInput / TreeInputPart): each time
   * `n` changes it's scrolled to the middle and lights up briefly. The first
   * drawn one when it appears more than once. A standard part hidden by
   * "Hide standard parts" turns that setting off first; nothing when it isn't
   * drawn for any other reason.
   */
  focus?: { id: string; n: number };
}

/** How long a focused part or box lights up, in ms (the CSS animation's length). */
const FLASH_MS = 1500;

export default function AssemblyTreeView({ input, boxHref, boxLinkHint, viewportClassName = "", focus }: AssemblyTreeViewProps) {
  const t = strings.useT();
  const [settings, setSettings] = useState<TreeSettings>(readSettings);
  const [zoom, setZoom] = useState<number | null>(null); // null: fit the width on load
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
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

  /** The scrolling area's width, kept up to date (window or panel resized). */
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => setViewportWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const fitZoom = () => {
    return fitZoomFor(viewport.current?.clientWidth ?? width, width);
  };
  /**
   * "Fit" would give 100% (the whole tree fits at full size): the 100% button
   * is left out. Follows resizes, the checkboxes (long names / images change
   * the size) and the data.
   */
  const fitsAtFullSize = viewportWidth !== null && fitZoomFor(viewportWidth, width) === 1;
  // The first view fits the width (not past 100%).
  useEffect(() => {
    if (zoom === null) setZoom(fitZoom());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
  const scale = zoom ?? 1;

  // focus: the part or box to the middle of the view, lit up for a moment.
  const [flashId, setFlashId] = useState<string | null>(null);
  /** A focus that waits for the redraw after "Hide standard parts" was turned off. */
  const pendingFocus = useRef<string | null>(null);
  const flashFrame = useRef(0);
  const flashTimer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      cancelAnimationFrame(flashFrame.current);
      window.clearTimeout(flashTimer.current);
    },
    [],
  );
  /** Scrolls the drawn item to the middle and lights it up; false when it isn't drawn. */
  const showItem = (id: string): boolean => {
    const el = viewport.current;
    if (!el) return false;
    const target = Array.from(el.querySelectorAll<HTMLElement>("[data-tree-id]")).find((x) => x.dataset.treeId === id);
    if (!target) return false;
    const v = el.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    el.scrollBy({ left: r.left + r.width / 2 - (v.left + v.width / 2), top: r.top + r.height / 2 - (v.top + v.height / 2) });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    cancelAnimationFrame(flashFrame.current);
    window.clearTimeout(flashTimer.current);
    setFlashId(null);
    flashFrame.current = requestAnimationFrame(() => setFlashId(id));
    flashTimer.current = window.setTimeout(() => setFlashId(null), FLASH_MS + 100);
    return true;
  };
  useEffect(() => {
    pendingFocus.current = null;
    if (!focus || showItem(focus.id)) return;
    // Not drawn only because standard parts are hidden: show them (as unticking
    // the box does), then focus after the redraw. Any other reason: nothing.
    if (!settings.hidePurchased) return;
    const shown = layoutTreeInput(input, { ...settings, hidePurchased: false, measure: measureText });
    if (!shown.parts.some((p) => p.partId === focus.id)) return;
    pendingFocus.current = focus.id;
    setSetting("hidePurchased", false);
    // Only when asked again (n), not on every redraw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n, focus?.id]);
  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null || settings.hidePurchased) return;
    pendingFocus.current = null;
    showItem(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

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

  const countOf = (n: number, one: "assemblyCountOne" | "partCountOne", many: "assemblyCount" | "partCount") => (n === 1 ? t(one) : t(many, { n }));
  const shownCounts = {
    assemblies: countOf(layout.boxes.length, "assemblyCountOne", "assemblyCount"),
    parts: countOf(layout.parts.length, "partCountOne", "partCount"),
  };
  // With items hidden: how many (bought/standard parts and whole sub-assemblies).
  const counts =
    settings.hidePurchased && layout.hidden > 0
      ? layout.hidden === 1 ? t("countsHiddenOne", shownCounts) : t("countsHidden", { ...shownCounts, n: layout.hidden })
      : t("counts", shownCounts);

  return (
    <div className="assembly-tree-view space-y-2">
      <div className="assembly-tree-controls flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        <span className="assembly-tree-counts" style={{ marginInlineEnd: "auto" }}>{counts}</span>
        {SETTING_LABELS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5 cursor-pointer select-none" style={{ marginInlineEnd: 4 }}>
            <input type="checkbox" checked={settings[key]} onChange={(e) => setSetting(key, e.target.checked)} />
            {t(label)}
          </label>
        ))}
        <span className="flex items-center gap-1">
          <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale / 1.25))} aria-label={t("zoomOut")}>−</button>
          <span className="w-10 text-center tabular-nums">{Math.round(scale * 100)}%</span>
          <button type="button" className="tree-btn" onClick={() => setZoom(clampZoom(scale * 1.25))} aria-label={t("zoomIn")}>+</button>
          <button type="button" className="tree-btn" onClick={() => setZoom(fitZoom())}>{t("fit")}</button>
          {!fitsAtFullSize && (
            <button type="button" className="tree-btn" onClick={() => setZoom(1)}>100%</button>
          )}
        </span>
      </div>

      <ImageLightbox src={enlarged} images={shownImages} onClose={() => setEnlarged(null)} />

      <div
        ref={viewport}
        // The drawing stays left to right in Hebrew (its layout and drag-to-scroll are measured that way).
        dir="ltr"
        className={`table-theme-vars assembly-tree-viewport ${viewportClassName}`}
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
            {layout.boxes.map((b) => {
              const href = b.missing ? null : boxHref?.(b.bomId) ?? null;
              const props = {
                "data-tree-id": b.bomId,
                className: `assembly-tree-box${flashId === b.bomId ? " is-flash" : ""}${b.problem ? " has-problem" : ""}${b.root ? " is-root" : ""}${b.bought ? " is-bought" : ""}${b.missing ? " is-missing" : ""}${href ? "" : " is-static"}`,
                style: { left: b.x + PAD, top: b.y + PAD, width: b.w, height: b.h, padding: `${BOX_PAD_Y}px ${BOX_PAD_X}px`, gap: BOX_IMAGE_GAP },
                // The problem first, then what it is.
                title: [b.problem ? `⚠ ${b.problem}` : "", b.catalogNumber, b.name, b.bought ? t("boughtWhole") : "", b.missing ? t("notInDatabase") : href ? boxLinkHint ?? "" : ""]
                  .filter(Boolean)
                  .join("\n"),
              };
              const content = (
                <>
                  {b.problem && (
                    <span className="assembly-tree-warn">
                      <WarnIcon />
                    </span>
                  )}
                  <span className="assembly-tree-box-text">
                    <span className="assembly-tree-number">
                      {b.catalogNumber || b.name || t("noCatalog")}
                      {b.quantity > 1 && <span className="assembly-tree-qty"> {quantityText(b.quantity)}</span>}
                    </span>
                    {b.catalogNumber && b.name && <span className="assembly-tree-name" dir="auto">{b.name}</span>}
                    {b.missing && <span className="assembly-tree-name">{t("notInDatabase")}</span>}
                  </span>
                  {b.imageSrc && (
                    <span
                      className="assembly-tree-image"
                      style={{ width: BOX_IMAGE, height: BOX_IMAGE }}
                      title={t("clickToEnlarge")}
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
                data-tree-id={p.partId}
                className={`assembly-tree-part${flashId === p.partId ? " is-flash" : ""}${p.purchased ? " is-purchased" : ""}`}
                style={{ left: p.x + PAD, top: p.y + PAD, height: p.h }}
                title={[p.problem ? `⚠ ${p.problem}\n` : "", [p.catalogNumber, p.name, quantityText(p.quantity)].filter(Boolean).join("  ")].join("")}
              >
                <span className="assembly-tree-part-text" style={{ width: p.w }}>
                  {p.problem && <WarnIcon />}
                  {p.catalogNumber && <span className="assembly-tree-number">{p.catalogNumber}</span>}
                  {p.name && <span className="assembly-tree-name">{p.name}</span>}
                  {p.quantity > 1 && <span className="assembly-tree-qty">{quantityText(p.quantity)}</span>}
                </span>
                {p.imageSrc && (
                  <span
                    className="assembly-tree-image"
                    style={{ width: PART_IMAGE, height: PART_IMAGE, marginLeft: PART_IMAGE_GAP }}
                    title={t("clickToEnlarge")}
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
