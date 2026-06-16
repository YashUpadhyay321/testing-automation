import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import SectionCard from "../components/SectionCard";
import Tabs from "../components/Tabs";
import Loader from "../components/Loader";
import api, { runDesignValidationUpload } from "../services/api";
import { normalizeHttpUrl } from "../utils/normalizeUrl";

function cn(...parts) {
  return parts.filter(Boolean).join(" ");
}

function displayBrowserName(browser) {
  return browser === "webkit" ? "safari" : browser;
}

function formatPct(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "-";
  return `${n.toFixed(2)}%`;
}

function formatCount(n, noun) {
  const count = Number.isFinite(n) ? n : 0;
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function verdictFromMatch(matchPercent) {
  if (typeof matchPercent !== "number") return "Pending";
  if (matchPercent >= 95) return "Excellent";
  if (matchPercent >= 85) return "Good";
  if (matchPercent >= 70) return "Needs review";
  return "Poor";
}

function formatLineHeight(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "-";
  return `${value.toFixed(0)}px`;
}

function formatRatio(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "-";
  return `${(value * 100).toFixed(0)}%`;
}

function formatPxDelta(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "-";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(0)}px`;
}

function compactFontFamily(value) {
  if (!value) return "-";
  return String(value).split(",")[0].replace(/['"]/g, "").trim() || "-";
}

function getRegionTone(accent) {
  switch (accent) {
    case "violet":
      return {
        border: "border-violet-200",
        badge: "bg-violet-50 text-violet-700 ring-violet-100",
        chip: "bg-violet-600 text-white",
        panel: "bg-violet-50/70",
        hint: "border-violet-100 bg-violet-50 text-violet-900",
      };
    case "sky":
      return {
        border: "border-sky-200",
        badge: "bg-sky-50 text-sky-700 ring-sky-100",
        chip: "bg-sky-600 text-white",
        panel: "bg-sky-50/70",
        hint: "border-sky-100 bg-sky-50 text-sky-900",
      };
    case "emerald":
      return {
        border: "border-emerald-200",
        badge: "bg-emerald-50 text-emerald-700 ring-emerald-100",
        chip: "bg-emerald-600 text-white",
        panel: "bg-emerald-50/70",
        hint: "border-emerald-100 bg-emerald-50 text-emerald-900",
      };
    case "amber":
      return {
        border: "border-amber-200",
        badge: "bg-amber-50 text-amber-700 ring-amber-100",
        chip: "bg-amber-500 text-white",
        panel: "bg-amber-50/70",
        hint: "border-amber-100 bg-amber-50 text-amber-900",
      };
    case "rose":
      return {
        border: "border-rose-200",
        badge: "bg-rose-50 text-rose-700 ring-rose-100",
        chip: "bg-rose-600 text-white",
        panel: "bg-rose-50/70",
        hint: "border-rose-100 bg-rose-50 text-rose-900",
      };
    case "slate":
      return {
        border: "border-slate-200",
        badge: "bg-slate-100 text-slate-700 ring-slate-200",
        chip: "bg-slate-700 text-white",
        panel: "bg-slate-50/70",
        hint: "border-slate-200 bg-slate-50 text-slate-900",
      };
    default:
      return {
        border: "border-indigo-200",
        badge: "bg-indigo-50 text-indigo-700 ring-indigo-100",
        chip: "bg-indigo-600 text-white",
        panel: "bg-indigo-50/70",
        hint: "border-indigo-100 bg-indigo-50 text-indigo-900",
      };
  }
}

function describeMismatchRegion(box, imageSize) {
  const x = Math.max(0, Number(box?.x || 0));
  const y = Math.max(0, Number(box?.y || 0));
  const width = Math.max(1, Number(box?.width || 0));
  const height = Math.max(1, Number(box?.height || 0));
  const area = width * height;
  const density = typeof box?.density === "number" && !Number.isNaN(box.density) ? box.density : null;
  const imageWidth = Number(imageSize?.width || 0);
  const imageHeight = Number(imageSize?.height || 0);
  const hasImageSize = imageWidth > 0 && imageHeight > 0;
  const areaPct = hasImageSize ? area / (imageWidth * imageHeight) : null;
  const centerX = hasImageSize ? (x + width / 2) / imageWidth : null;
  const centerY = hasImageSize ? (y + height / 2) / imageHeight : null;

  let label = "Highlighted region";
  let summary = "This area differs from the design image.";
  let hint = "Click the region to inspect it more closely.";
  let accent = "indigo";

  if (hasImageSize) {
    if (centerY < 0.12) {
      label = "Header / navigation";
      summary = "This sits at the top of the page where brand and menu items usually live.";
      hint = "Check the logo, nav spacing, and header height.";
      accent = "indigo";
    } else if (centerY < 0.32) {
      label = "Hero / headline area";
      summary = "This is in the hero area, so headline or CTA spacing may be off.";
      hint = "Check headline size, button alignment, and intro spacing.";
      accent = "violet";
    } else if (centerY > 0.84) {
      label = "Footer / bottom area";
      summary = "This region is close to the bottom of the page, which often means footer content changed.";
      hint = "Check footer spacing, links, and closing sections.";
      accent = "slate";
    } else if ((width / imageWidth) > 0.75) {
      label = "Full-width section";
      summary = "A wide section differs here, so a row or container may be off.";
      hint = "Check container width, wrapping, and background blocks.";
      accent = "sky";
    } else if ((width / imageWidth) < 0.28 && (height / imageHeight) < 0.25) {
      label = "Small text block";
      summary = "A small block changed, which often points to typography or line-height differences.";
      hint = "Check font size, line height, and text wrapping.";
      accent = "emerald";
    } else if (centerX < 0.33) {
      label = "Left column";
      summary = "This is on the left side of the layout.";
      hint = "Check left-column alignment and card spacing.";
      accent = "amber";
    } else if (centerX > 0.67) {
      label = "Right column";
      summary = "This is on the right side of the layout.";
      hint = "Check side panel spacing and stacked content.";
      accent = "rose";
    }
  }

  const position = hasImageSize
    ? `${centerY < 0.33 ? "top" : centerY < 0.66 ? "middle" : "bottom"} - ${
        centerX < 0.33 ? "left" : centerX > 0.67 ? "right" : "center"
      }`
    : `x ${x}px, y ${y}px`;

  const size = `${width}px x ${height}px`;
  const footprint =
    area < 1600 ? "Tiny change" : area < 6400 ? "Small change" : area < 20000 ? "Medium change" : "Large change";
  const coverageLabel = areaPct !== null ? `${Math.max(1, Math.round(areaPct * 100))}% of page` : null;

  return {
    label,
    summary,
    hint,
    position,
    size,
    footprint,
    coverageLabel,
    accent,
    areaPct,
    density,
    hasImageSize,
  };
}

function PassFailBadge({ matchPercent, threshold = 95 }) {
  const pass = typeof matchPercent === "number" ? matchPercent >= threshold : false;
  return (
    <span
      className={cn(
        "wtp-badge ring-1 ring-inset",
        pass
          ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
          : "bg-rose-50 text-rose-800 ring-rose-200"
      )}
      title={`Threshold: ${threshold}%`}
    >
      {pass ? "Pass" : "Fail"}
    </span>
  );
}

function Dropzone({ file, previewUrl, onPickFile, onClear, preparing = false }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  function openPicker() {
    inputRef.current?.click();
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onPickFile(f);
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPickFile(f);
        }}
      />

      <div
        className={cn(
          "wtp-card-soft group relative flex min-h-44 cursor-pointer items-stretch overflow-hidden border-dashed p-4 transition",
          dragOver ? "border-indigo-300 bg-indigo-50" : "hover:border-indigo-200"
        )}
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={(e) => (e.key === "Enter" ? openPicker() : null)}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {!file ? (
          <div className="flex w-full items-center justify-center">
            <div className="text-center">
              <div className="text-sm font-semibold text-slate-900">Upload design image</div>
              <div className="mt-1 text-xs text-slate-600">
                Drag & drop PNG/JPG/JPEG/WEBP here, or click to browse.
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                Max 15MB
              </div>
            </div>
          </div>
        ) : (
          <div className="grid w-full gap-4 lg:grid-cols-[180px_1fr]">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
              <img
                src={previewUrl}
                alt="Selected design preview"
                className="h-full w-full object-contain"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/60 to-transparent p-2">
                <div className="text-[11px] font-semibold text-white">Preview</div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-4">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">{file.name}</div>
                <div className="mt-1 text-xs text-slate-600">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
                    PNG preview ready
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                    Click anywhere to replace
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="wtp-btn-ghost px-3 py-2"
                  onClick={(e) => {
                    e.stopPropagation();
                    openPicker();
                  }}
                >
                  Replace
                </button>
                <button
                  type="button"
                  className="wtp-btn-ghost px-3 py-2"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClear();
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        )}

        {previewUrl ? (
          <div className="pointer-events-none absolute inset-0 opacity-[0.04] transition group-hover:opacity-[0.06]">
            <img
              src={previewUrl}
              alt="Design preview background"
              className="h-full w-full object-cover blur-[1px]"
            />
          </div>
        ) : null}
      </div>

      {preparing ? (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader />
          Preparing image...
        </div>
      ) : null}
    </div>
  );
}

function ImageCompare({ designSrc, websiteSrc, slider, onSliderChange }) {
  return (
    <div className="wtp-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-2">
        <div className="text-xs font-semibold text-slate-700">Design vs website</div>
        <div className="text-xs text-slate-600">Move the slider to inspect changes</div>
      </div>

      <div className="relative bg-white">
        <img
          src={websiteSrc}
          alt="Website screenshot"
          className="block h-[500px] w-full bg-slate-50 object-contain"
          loading="lazy"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
        >
          <img
            src={designSrc}
            alt="Design image"
            className="block h-[500px] w-full bg-slate-50 object-contain"
            loading="lazy"
          />
        </div>

        <div
          className="pointer-events-none absolute bottom-0 top-0 w-[2px] bg-indigo-500/90"
          style={{ left: `${slider}%` }}
        />
      </div>

      <div className="border-t bg-white px-4 py-3">
        <input
          type="range"
          min={0}
          max={100}
          value={slider}
          onChange={(e) => onSliderChange(Number(e.target.value))}
          className="w-full"
        />
      </div>
    </div>
  );
}

function DiffViewer({ baseSrc, diffSrc, boxes }) {
  const imgRef = useRef(null);
  const scrollRef = useRef(null);
  const [dims, setDims] = useState({ naturalWidth: 0, naturalHeight: 0 });
  const [zoom, setZoom] = useState(1);
  const [zoomTouched, setZoomTouched] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const sortedBoxes = useMemo(() => {
    return [...(boxes || [])].sort((a, b) => {
      const areaA = (a.width || 0) * (a.height || 0);
      const areaB = (b.width || 0) * (b.height || 0);
      return areaB - areaA || (a.y || 0) - (b.y || 0) || (a.x || 0) - (b.x || 0);
    });
  }, [boxes]);

  const activeBox = sortedBoxes[selectedIndex] || null;
  const activeRegion = useMemo(() => describeMismatchRegion(activeBox, dims), [activeBox, dims]);
  const activeTone = getRegionTone(activeRegion.accent);
  const visibleRegions = sortedBoxes.slice(0, 12);
  const largestVisibleArea = useMemo(() => {
    return visibleRegions.reduce((max, item) => {
      const area = (item.width || 0) * (item.height || 0);
      return Math.max(max, area);
    }, 1);
  }, [visibleRegions]);
  const dimensionsReady = Boolean(dims.naturalWidth && dims.naturalHeight);

  useEffect(() => {
    function update() {
      const img = imgRef.current;
      if (!img) return;
      setDims({
        naturalWidth: img.naturalWidth || 0,
        naturalHeight: img.naturalHeight || 0,
      });
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    setZoomTouched(false);
    setZoom(1);
    setSelectedIndex(0);
    setDims({ naturalWidth: 0, naturalHeight: 0 });
  }, [baseSrc]);

  useEffect(() => {
    if (!dims.naturalWidth || zoomTouched) return;
    const suggested = Math.min(2.5, Math.max(0.6, Math.round((900 / dims.naturalWidth) * 10) / 10));
    setZoom(suggested);
  }, [dims.naturalWidth, zoomTouched]);

  useEffect(() => {
    const box = activeBox;
    const container = scrollRef.current;
    if (!box || !container || !dims.naturalWidth || !dims.naturalHeight) return;

    const nextWidth = dims.naturalWidth * zoom;
    const nextHeight = dims.naturalHeight * zoom;
    const targetLeft = Math.max(0, box.x * zoom - container.clientWidth / 2 + (box.width * zoom) / 2);
    const targetTop = Math.max(0, box.y * zoom - container.clientHeight / 2 + (box.height * zoom) / 2);

    if (nextWidth > container.clientWidth || nextHeight > container.clientHeight) {
      container.scrollTo({ left: targetLeft, top: targetTop, behavior: "smooth" });
    }
  }, [activeBox, dims.naturalWidth, dims.naturalHeight, zoom]);

  const displayZoom = Math.max(0.5, zoom);
  const displayWidth = dims.naturalWidth ? Math.round(dims.naturalWidth * displayZoom) : 0;
  const displayHeight = dims.naturalHeight ? Math.round(dims.naturalHeight * displayZoom) : 0;

  function applyZoom(nextZoom) {
    setZoom(nextZoom);
    setZoomTouched(true);
  }

  function resetZoom() {
    if (!dims.naturalWidth) return;
    const suggested = Math.min(2.5, Math.max(0.6, Math.round((900 / dims.naturalWidth) * 10) / 10));
    setZoom(suggested);
    setZoomTouched(true);
  }

  const activeIndexLabel = sortedBoxes.length ? `${selectedIndex + 1} of ${sortedBoxes.length}` : "No regions";

  return (
    <div className="wtp-card overflow-hidden">
      <div className="border-b bg-gradient-to-r from-slate-50 via-white to-indigo-50/60 px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-600">
              Mismatch explorer
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              What changed on the page?
            </div>
            <div className="mt-1 max-w-2xl text-xs text-slate-600">
              Click a highlighted region. We show a friendly explanation, the likely section of the page,
              and the biggest mismatch areas first.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="wtp-badge-muted bg-white ring-1 ring-inset ring-slate-200">
              {formatCount(sortedBoxes.length, "highlighted region")}
            </span>
            <button type="button" className="wtp-btn-ghost px-3 py-1.5 text-xs" onClick={() => applyZoom(1)}>
              1x
            </button>
            <button type="button" className="wtp-btn-ghost px-3 py-1.5 text-xs" onClick={() => applyZoom(1.25)}>
              1.25x
            </button>
            <button type="button" className="wtp-btn-ghost px-3 py-1.5 text-xs" onClick={() => applyZoom(1.6)}>
              1.6x
            </button>
            <button type="button" className="wtp-btn-ghost px-3 py-1.5 text-xs" onClick={resetZoom}>
              Fit
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.08),transparent_32%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.08),transparent_30%),linear-gradient(180deg,rgba(248,250,252,0.95),rgba(255,255,255,1))] p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <div className={cn("rounded-3xl border p-4 shadow-sm", activeTone.panel, activeTone.border)}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Selected region
                </div>
                <div className="mt-1 text-base font-semibold text-slate-900">{activeRegion.label}</div>
                <div className="mt-1 max-w-2xl text-sm text-slate-700">{activeRegion.summary}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("wtp-badge", activeTone.chip)}>{activeIndexLabel}</span>
                <span className="wtp-badge-muted bg-white ring-1 ring-inset ring-slate-200">
                  {activeRegion.coverageLabel || activeRegion.footprint}
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/90 p-3 ring-1 ring-inset ring-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Location</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{activeRegion.position}</div>
              </div>
              <div className="rounded-2xl bg-white/90 p-3 ring-1 ring-inset ring-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Box size</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{activeRegion.size}</div>
              </div>
              <div className="rounded-2xl bg-white/90 p-3 ring-1 ring-inset ring-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Footprint</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {activeRegion.footprint}
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-700">
              {dimensionsReady && activeRegion.coverageLabel ? (
                <span>
                  This change covers about <span className="font-semibold text-slate-900">{activeRegion.coverageLabel}</span>
                  . We keep the pixel size visible so it is easy to compare with nearby regions.
                </span>
              ) : (
                <span>
                  The screenshot is still loading, so we are showing the pixel size and location first.
                </span>
              )}
            </div>

            <div className={cn("mt-4 rounded-2xl border px-4 py-3 text-sm", activeTone.hint)}>
              <div className="font-semibold">What to check</div>
              <div className="mt-1">{activeRegion.hint}</div>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="max-h-[560px] overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div
              className="relative mx-auto bg-white"
              style={{
                width: displayWidth ? `${displayWidth}px` : "100%",
                height: displayHeight ? `${displayHeight}px` : "420px",
                minWidth: "100%",
              }}
            >
              <img
                ref={imgRef}
                src={baseSrc || diffSrc}
                alt="Website screenshot"
                className="block h-full w-full select-none bg-slate-50"
                style={{
                  imageRendering: displayZoom > 1.4 ? "pixelated" : "auto",
                }}
                loading="lazy"
                onLoad={() => {
                  const img = imgRef.current;
                  if (!img) return;
                  setDims({
                    naturalWidth: img.naturalWidth || 0,
                    naturalHeight: img.naturalHeight || 0,
                  });
                }}
              />

              <div className="pointer-events-auto absolute inset-0">
                {(sortedBoxes || []).map((b, idx) => {
                  const selected = idx === selectedIndex;
                  return (
                    <button
                      key={`${b.x}:${b.y}:${b.width}:${b.height}:${idx}`}
                      type="button"
                      aria-label={`Mismatch region ${idx + 1}`}
                      className={cn(
                        "absolute rounded-md border text-left transition",
                        selected
                          ? "border-indigo-500 bg-indigo-400/20 shadow-[0_0_0_2px_rgba(79,70,229,0.22)]"
                          : "border-rose-500/70 bg-rose-500/10 hover:bg-rose-500/15"
                      )}
                      style={{
                        left: `${b.x * displayZoom}px`,
                        top: `${b.y * displayZoom}px`,
                        width: `${Math.max(8, b.width * displayZoom)}px`,
                        height: `${Math.max(8, b.height * displayZoom)}px`,
                      }}
                      onClick={() => setSelectedIndex(idx)}
                      title={`Region ${idx + 1}`}
                    >
                      <span
                        className={cn(
                          "absolute -left-1.5 -top-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold shadow-sm",
                          selected ? "bg-indigo-600 text-white" : "bg-rose-600 text-white"
                        )}
                      >
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-3xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="text-sm font-semibold text-slate-900">Largest changes</div>
            <div className="mt-1 text-xs text-slate-500">
              The biggest regions are listed first because they usually explain the most visible
              difference.
            </div>
          </div>

          <div className="max-h-[560px] space-y-2 overflow-auto pr-1">
            {visibleRegions.length ? (
              visibleRegions.map((b, idx) => {
                const insight = describeMismatchRegion(b, dims);
                const selected = idx === selectedIndex;
                const tone = getRegionTone(insight.accent);
                const fill = Math.max(12, Math.round(((b.width || 0) * (b.height || 0)) / largestVisibleArea * 100));
                return (
                  <button
                    key={`region:${b.x}:${b.y}:${b.width}:${b.height}:${idx}`}
                    type="button"
                    className={cn(
                      "w-full rounded-2xl border p-3 text-left transition",
                      selected
                        ? "border-indigo-300 bg-indigo-50 shadow-[0_12px_30px_-18px_rgba(79,70,229,0.45)]"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    )}
                    onClick={() => setSelectedIndex(idx)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-inset",
                              selected
                                ? "bg-indigo-600 text-white ring-indigo-200"
                                : "bg-slate-100 text-slate-700 ring-slate-200"
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-900">{insight.label}</div>
                            <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{insight.summary}</div>
                          </div>
                        </div>
                      </div>
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", tone.badge)}>
                        {insight.footprint}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                        {insight.position}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                        {insight.size}
                      </span>
                      {insight.coverageLabel ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                          {insight.coverageLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full bg-gradient-to-r",
                          selected ? "from-indigo-600 via-violet-500 to-sky-400" : "from-indigo-500 via-violet-500 to-sky-400"
                        )}
                        style={{ width: `${fill}%` }}
                      />
                    </div>
                    <div className="mt-3 text-xs font-medium text-slate-500">
                      Click to focus this area on the preview.
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
                No highlighted regions found.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TextCompare({ ocrLines = [], comparisons = [], ocrSummary = {}, comparisonSummary = {} }) {
  const lines = Array.isArray(ocrLines) ? ocrLines.slice(0, 8) : [];
  const matches = Array.isArray(comparisons) ? comparisons.slice(0, 8) : [];
  const displayRows = lines.map((line, index) => ({
    line,
    match: matches[index] || null,
  }));

  const detectedCount = Number.isFinite(ocrSummary.lineCount) ? ocrSummary.lineCount : lines.length;
  const analyzedCount = Number.isFinite(comparisonSummary.analyzedLineCount)
    ? comparisonSummary.analyzedLineCount
    : Number.isFinite(comparisonSummary.lineCount)
      ? comparisonSummary.lineCount
      : matches.length || lines.length;
  const matchedCount = Number.isFinite(comparisonSummary.matchedCount) ? comparisonSummary.matchedCount : 0;
  const unmatchedCount = Number.isFinite(comparisonSummary.unmatchedCount)
    ? comparisonSummary.unmatchedCount
    : Math.max(0, analyzedCount - matchedCount);
  const matchRate = analyzedCount ? matchedCount / analyzedCount : 0;

  const statCards = [
    {
      label: "Text found",
      value: detectedCount,
      detail: "Text blocks in the design image",
    },
    {
      label: "Reviewed",
      value: analyzedCount,
      detail: "Compared in detail",
    },
    {
      label: "Matched",
      value: matchedCount,
      detail: `${formatRatio(matchRate)} match rate`,
    },
    {
      label: "Needs review",
      value: unmatchedCount,
      detail: "Needs review",
    },
  ];

  const summaryLine =
    `We detected ${formatCount(detectedCount, "text block")} in the design image and compared ` +
    `${formatCount(analyzedCount, "text block")} in detail. ` +
    `${formatCount(matchedCount, "block")} matched the live page and ${formatCount(unmatchedCount, "block")} did not.`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-sky-50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="wtp-badge ring-1 ring-inset bg-indigo-600 text-white ring-indigo-300">
            Plain English summary
          </span>
          <div className="text-sm font-semibold text-slate-900">{summaryLine}</div>
        </div>
        <div className="mt-2 text-xs text-slate-500">
          Showing the first 8 saved text rows and their closest live matches. The detailed report
          compares the strongest blocks so the result stays readable.
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="wtp-kpi">
            <div className="text-xs font-semibold text-slate-600">{card.label}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{card.value}</div>
            <div className="mt-1 text-xs text-slate-500">{card.detail}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="wtp-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-2">
            <div className="text-xs font-semibold text-slate-700">Text found in the design</div>
            <div className="text-xs text-slate-600">Text blocks and approximate positions</div>
          </div>
          <div className="max-h-[460px] space-y-2 overflow-auto p-4">
            {displayRows.length ? (
              displayRows.map(({ line, match }, index) => {
                const statusLabel = match?.live ? "Matched" : match ? "No live match" : "Not analyzed";
                const statusClass = match?.live
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                  : match
                    ? "bg-rose-50 text-rose-700 ring-rose-100"
                    : "bg-slate-100 text-slate-600 ring-slate-200";
                return (
                  <div key={`${line.text}:${index}`} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{line.text}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        BBox {line.bbox?.x ?? 0},{line.bbox?.y ?? 0} {line.bbox?.width ?? 0}x{line.bbox?.height ?? 0}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", statusClass)}>
                        {statusLabel}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                        {typeof line.confidence === "number" ? `${line.confidence.toFixed(0)}% confidence` : "n/a"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-slate-800">Image font size:</span>{" "}
                      {line.estimatedFontSize ? `${line.estimatedFontSize}px` : "-"}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Image line height:</span>{" "}
                      {line.estimatedLineHeight ? `${line.estimatedLineHeight}px` : "-"}
                    </div>
                  </div>
                </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                No text blocks were detected in the design image.
              </div>
            )}
          </div>
        </div>

        <div className="wtp-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-2">
            <div className="text-xs font-semibold text-slate-700">Closest live matches</div>
            <div className="text-xs text-slate-600">Typography, spacing, and text similarity</div>
          </div>
          <div className="max-h-[460px] space-y-2 overflow-auto p-4">
            {matches.length ? (
              matches.map((match, index) => (
                <div key={`${match.text}:${index}`} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{match.text}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        Live text: {match.live?.text || "No live match"}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
                        match.issues?.length
                          ? "bg-rose-50 text-rose-700 ring-rose-100"
                          : "bg-emerald-50 text-emerald-700 ring-emerald-100"
                      )}
                    >
                      {match.live ? formatPct((match.similarity || 0) * 100) : "No match"}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-200">
                      <div className="font-semibold text-slate-800">Image estimate</div>
                      <div className="mt-1">
                        Size {match.image?.estimatedFontSize ? `${match.image.estimatedFontSize}px` : "-"} - Line{" "}
                        {match.image?.estimatedLineHeight ? `${match.image.estimatedLineHeight}px` : "-"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-200">
                      <div className="font-semibold text-slate-800">Live style</div>
                      <div className="mt-1">
                        Size {match.live?.fontSize ? `${match.live.fontSize}px` : "-"} - Line{" "}
                        {formatLineHeight(match.live?.lineHeight)} - Weight {match.live?.fontWeight || "-"}
                      </div>
                      <div className="mt-1 truncate">Family {compactFontFamily(match.live?.fontFamily)}</div>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-slate-800">Font delta:</span>{" "}
                      {formatPxDelta(match.deltas?.fontSizeDelta)}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Line delta:</span>{" "}
                      {formatPxDelta(match.deltas?.lineHeightDelta)}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">X offset:</span>{" "}
                      {formatPxDelta(match.deltas?.xDelta)}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Y offset:</span>{" "}
                      {formatPxDelta(match.deltas?.yDelta)}
                    </div>
                  </div>

                  {match.issues?.length ? (
                    <div className="mt-3 space-y-2">
                      {match.issues.map((issue, idx) => (
                        <div
                          key={`${issue.type}:${issue.message}:${idx}`}
                          className={cn(
                            "rounded-xl border p-2",
                            issue.severity === "critical"
                              ? "border-rose-200 bg-rose-50/70"
                              : issue.severity === "warning"
                                ? "border-amber-200 bg-amber-50/70"
                                : "border-slate-200 bg-slate-50/70"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-900">{issue.type}</div>
                            <span className="wtp-badge-muted">{issue.severity}</span>
                          </div>
                          <div className="mt-1 text-xs text-slate-700">{issue.message}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                No close text matches yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DesignValidation() {
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [designFile, setDesignFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const [activeBrowser, setActiveBrowser] = useState("");
  const [activeViewport, setActiveViewport] = useState("");
  const [activeTab, setActiveTab] = useState("compare"); // compare | diff | issues
  const [slider, setSlider] = useState(50);

  async function resizeImageFileToPng(file, { maxLongSide = 2000 } = {}) {
    // Converts PNG/JPG/JPEG/WEBP into a PNG, and downscales if too large.
    const bitmap = await createImageBitmap(file);
    const longSide = Math.max(bitmap.width, bitmap.height);
    const scale = longSide > maxLongSide ? maxLongSide / longSide : 1;
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/png");
    });
    if (!blob) throw new Error("Failed to process design image.");

    const safeName = (file.name || "design").replace(/\.[^/.]+$/, "");
    return new File([blob], `${safeName}.png`, { type: "image/png" });
  }

  function pickDesignFile(file) {
    // manage object URL here to avoid setState-in-effect lint rule
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!file) {
      setDesignFile(null);
      setPreviewUrl("");
      return;
    }

    setPreparing(true);
    (async () => {
      try {
        const prepared = await resizeImageFileToPng(file, { maxLongSide: 2000 });
        setDesignFile(prepared);
        setPreviewUrl(URL.createObjectURL(prepared));
        setError("");
      } catch (e) {
        setDesignFile(null);
        setPreviewUrl("");
        setError(e?.message || "Invalid design image.");
      } finally {
        setPreparing(false);
      }
    })();
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const grouped = useMemo(() => {
    const items = result?.items || [];
    const out = {};
    for (const it of items) {
      out[it.browser] = out[it.browser] || [];
      out[it.browser].push(it);
    }
    return out;
  }, [result]);

  const browserTabs = useMemo(() => {
    const keys = Object.keys(grouped);
    return keys.map((k) => ({ key: k, label: displayBrowserName(k), count: grouped[k].length }));
  }, [grouped]);

  const selectedBrowser = activeBrowser || browserTabs[0]?.key || "";
  const activeItems = useMemo(() => grouped[selectedBrowser] || [], [grouped, selectedBrowser]);
  const viewportTabs = useMemo(() => {
    const order = { mobile: 1, tablet: 2, desktop: 3 };
    return activeItems
      .slice()
      .sort((a, b) => {
        const la = a.viewport?.label || a.viewport_label;
        const lb = b.viewport?.label || b.viewport_label;
        return (order[la] || 99) - (order[lb] || 99);
      })
      .map((it) => ({
        key: it.viewport?.label || `${it.viewport_label}`,
        label: it.viewport?.label || it.viewport_label,
      }));
  }, [activeItems]);

  const selectedViewport = activeViewport || viewportTabs[0]?.key || "";
  const activeItem = useMemo(() => {
    if (!activeItems.length) return null;
    if (!selectedViewport) return activeItems[0];
    return (
      activeItems.find((it) => (it.viewport?.label || it.viewport_label) === selectedViewport) ||
      activeItems[0]
    );
  }, [activeItems, selectedViewport]);

  const runAnalysis = result?.analysis || {};
  const ocrSummary = runAnalysis.ocr || {};
  const typographySummary = runAnalysis.typography || {};
  const spacingSummary = runAnalysis.spacing || {};
  const ocrLines = Array.isArray(ocrSummary.lines) ? ocrSummary.lines : [];
  const selectedComparisonSummary = activeItem?.analysis?.typography?.summary || {};
  const selectedComparisons = Array.isArray(activeItem?.analysis?.typography?.comparisons)
    ? activeItem.analysis.typography.comparisons
    : [];
  const analyzedTextCount = Number.isFinite(selectedComparisonSummary.analyzedLineCount)
    ? selectedComparisonSummary.analyzedLineCount
    : Number.isFinite(selectedComparisonSummary.lineCount)
      ? selectedComparisonSummary.lineCount
      : selectedComparisons.length || 0;
  const matchedTextCount = Number.isFinite(selectedComparisonSummary.matchedCount)
    ? selectedComparisonSummary.matchedCount
    : 0;
  const unmatchedTextCount = Number.isFinite(selectedComparisonSummary.unmatchedCount)
    ? selectedComparisonSummary.unmatchedCount
    : Math.max(0, analyzedTextCount - matchedTextCount);
  const analyzedMatchRate = analyzedTextCount ? matchedTextCount / analyzedTextCount : 0;
  const typographyDriftCount =
    (typographySummary.fontSizeDriftCount || 0) +
    (typographySummary.lineHeightDriftCount || 0) +
    (typographySummary.textMismatchCount || 0);
  const spacingDriftCount = spacingSummary.spacingDriftCount || 0;
  const ocrCoverage = typeof result?.summary?.ocrCoverage === "number"
    ? result.summary.ocrCoverage
    : typeof ocrSummary.matchedCoverage === "number"
      ? ocrSummary.matchedCoverage
      : null;
  const ocrCoverageDisplay = typeof ocrCoverage === "number" ? formatRatio(ocrCoverage) : "-";
  const typographyDeltaDisplay =
    typeof typographySummary.avgFontSizeDelta === "number"
      ? formatPxDelta(typographySummary.avgFontSizeDelta)
      : "-";
  const spacingOffsetDisplay =
    typeof spacingSummary.avgXDelta === "number" ? formatPxDelta(spacingSummary.avgXDelta) : "-";
  const worstItem = useMemo(() => {
    return (result?.items || []).slice().sort((a, b) => (a.matchPercent || 0) - (b.matchPercent || 0))[0] || null;
  }, [result]);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);

    if (!websiteUrl.trim()) return setError("Website URL is required.");
    if (!designFile) return setError("Please upload a design image (PNG/JPG/JPEG/WEBP).");
    if (preparing) return setError("Please wait for the image to finish preparing.");

    setLoading(true);
    try {
      const data = await runDesignValidationUpload({
        name: name.trim(),
        websiteUrl: normalizeHttpUrl(websiteUrl),
        designFile,
      });
      setResult(data);
      const firstBrowser = data?.items?.[0]?.browser || "";
      setActiveBrowser(firstBrowser);
      const firstVp = data?.items?.find((it) => it.browser === firstBrowser)?.viewport?.label;
      setActiveViewport(firstVp || "");
      setActiveTab("compare");
      setSlider(50);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || "Failed to run Design Validation.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Design Validation</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload a design image and compare it against a live website screenshot.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          <SectionCard
            title="Inputs"
            description="Provide website URL and upload a PNG/JPG/JPEG/WEBP design image (auto-resized for comparison)."
            right={
              <button type="submit" className="wtp-btn-primary" disabled={loading}>
                {loading ? "Running..." : "Run Design Validation"}
              </button>
            }
          >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-semibold text-slate-900">Test Name</label>
              <input
                className="wtp-input"
                placeholder="e.g. Homepage design check"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div className="mt-1 text-xs text-slate-500">
                Optional. Used only for labeling the run.
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-900">Website URL</label>
              <input
                className="wtp-input"
                placeholder="https://example.com"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                onBlur={() => {
                  if (websiteUrl.trim()) setWebsiteUrl(normalizeHttpUrl(websiteUrl));
                }}
                required
              />
              <div className="mt-1 text-xs text-slate-500">
                Tip: you can paste <span className="font-medium">example.com</span> - we'll add{" "}
                <span className="font-medium">https://</span> automatically.
              </div>
            </div>
          </div>

            <div className="mt-5">
              <Dropzone
                file={designFile}
                previewUrl={previewUrl}
                onPickFile={pickDesignFile}
                onClear={() => pickDesignFile(null)}
                preparing={preparing}
              />
            </div>

          {error ? (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-5 flex items-center gap-3">
              <Loader />
              <div className="text-sm text-slate-600">
                Capturing screenshots, text, and typography details...
              </div>
            </div>
          ) : null}
          </SectionCard>
        </motion.div>
      </form>

      <AnimatePresence>
        {result ? (
          <motion.div
            className="space-y-6"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25 }}
          >
          <SectionCard
            title="Summary"
            description={`Visual match: ${formatPct(result.summary?.matchPercent)} - text coverage: ${ocrCoverageDisplay}`}
          >
            <div className="grid gap-3 md:grid-cols-4">
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Visual match</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {formatPct(result.summary?.matchPercent)}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Text coverage</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {ocrCoverageDisplay}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Font drift</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">{typographyDriftCount}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {typographyDeltaDisplay} average font-size delta
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Layout drift</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">{spacingDriftCount}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {spacingOffsetDisplay} x-offset average
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-indigo-50 via-white to-sky-50 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                  {verdictFromMatch(result.summary?.matchPercent)}
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {result.aiSummary?.headline || "Review differences across browser and viewport combinations."}
                </div>
              </div>
              <ul className="mt-3 grid gap-2 text-sm text-slate-700 md:grid-cols-2">
                {(result.aiSummary?.bullets || []).slice(0, 4).map((b) => (
                  <li key={b} className="rounded-xl bg-white/80 px-3 py-2 ring-1 ring-inset ring-slate-200">
                    {b}
                  </li>
                ))}
              </ul>
              <div className="mt-3 text-xs font-medium text-slate-500">
                {worstItem ? (
                  <>
                    Worst viewport: <span className="font-semibold text-slate-700">{displayBrowserName(worstItem.browser)} - {worstItem.viewport?.label || worstItem.viewport_label}</span>
                  </>
                ) : (
                  "No comparisons yet."
                )}
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Results"
            description="Pick a browser and viewport, then review the image comparison, text, typography, and issues."
          >
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <div className="text-xs font-semibold text-slate-600">Browser</div>
                  <div className="mt-2">
                    <Tabs
                      tabs={browserTabs}
                      activeKey={selectedBrowser}
                      onChange={(k) => {
                        setActiveBrowser(k);
                        setActiveViewport("");
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-600">Viewport</div>
                  <div className="mt-2">
                    <Tabs
                      tabs={viewportTabs}
                      activeKey={selectedViewport}
                      onChange={(k) => setActiveViewport(k)}
                    />
                  </div>
                </div>
              </div>

              {activeItem ? (
                <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
                  <div className="wtp-card-soft p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {displayBrowserName(activeBrowser)} -{" "}
                          {(activeItem.viewport?.label || activeItem.viewport_label) ?? "-"}
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          {activeItem.viewport?.width} x {activeItem.viewport?.height}
                        </div>
                      </div>
                      <PassFailBadge matchPercent={activeItem.matchPercent} />
                    </div>

                    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Run status
                          </div>
                          <div className="mt-1 text-sm font-semibold text-slate-900">
                            {verdictFromMatch(activeItem.matchPercent)}
                          </div>
                        </div>
                        <div className="text-right text-xs text-slate-500">
                          {formatPct(activeItem.mismatchPercent)} mismatch
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                          <div className="text-xs font-semibold text-slate-600">Match</div>
                          <div className="mt-1 text-lg font-bold text-slate-900">
                            {formatPct(activeItem.matchPercent)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                          <div className="text-xs font-semibold text-slate-600">Mismatch</div>
                          <div className="mt-1 text-lg font-bold text-slate-900">
                            {formatPct(activeItem.mismatchPercent)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {activeItem.analysis ? (
                      <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-semibold text-slate-900">Text & typography</div>
                          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                            Text + typography
                          </span>
                        </div>
                        <div className="mt-2 text-xs text-slate-500">
                          We found text in the design image. We compare the 24 most relevant lines
                          here so the report stays readable.
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">Text found:</span>{" "}
                            {activeItem.analysis.ocr?.lineCount ?? 0}
                          </div>
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">Analyzed:</span>{" "}
                            {analyzedTextCount}
                          </div>
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">Matched:</span>{" "}
                            {matchedTextCount}
                          </div>
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">No match:</span>{" "}
                            {unmatchedTextCount}
                          </div>
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">Match rate:</span>{" "}
                            {formatRatio(analyzedMatchRate)}
                          </div>
                          <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-200">
                            <span className="font-semibold text-slate-800">Drift flags:</span>{" "}
                            {`${selectedComparisonSummary.fontSizeDriftCount ?? 0} font, ${
                              selectedComparisonSummary.spacingDriftCount ?? 0
                            } spacing`}
                          </div>
                        </div>
                        <div className="mt-3 rounded-xl bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                          {unmatchedTextCount
                            ? `${unmatchedTextCount} analyzed blocks did not find a close live match.`
                            : "All analyzed blocks found a close live match."}
                        </div>
                        <div className="mt-3 text-xs text-slate-500">
                          Open the Text tab for the line-by-line view.
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-4">
                      <Tabs
                        tabs={[
                          { key: "compare", label: "Compare" },
                          { key: "diff", label: "Regions", count: activeItem.boxes?.length || 0 },
                          { key: "text", label: "Text", count: analyzedTextCount || ocrLines.length || 0 },
                          { key: "issues", label: "Issues", count: activeItem.issues?.length || 0 },
                        ]}
                        activeKey={activeTab}
                        onChange={setActiveTab}
                      />
                    </div>

                    {activeTab === "issues" ? (
                      <div className="mt-4 space-y-2">
                        {(activeItem.issues || []).length ? (
                          activeItem.issues.map((it, idx) => (
                            <div
                              key={`${it.type}:${it.severity}:${it.message}:${idx}`}
                              className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="font-semibold text-slate-900">{it.type}</div>
                                <span className="wtp-badge-muted">{it.severity}</span>
                              </div>
                              <div className="mt-1 text-sm text-slate-700">{it.message}</div>
                            </div>
                          ))
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
                            No obvious issues detected.
                          </div>
                        )}
                      </div>
                    ) : null}

                    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Tip: This comparison is pixel-based, so small font-rendering differences
                      can happen naturally across browsers. Large full-page screenshots are
                      expected when the selected viewport captures the whole page.
                    </div>
                  </div>

                  <div className="space-y-4">
                    {activeTab === "compare" ? (
                      <ImageCompare
                        designSrc={`${api.defaults.baseURL}${activeItem.designImagePath}`}
                        websiteSrc={`${api.defaults.baseURL}${activeItem.websiteImagePath}`}
                        slider={slider}
                        onSliderChange={setSlider}
                      />
                    ) : null}

                    {activeTab === "diff" ? (
                      <DiffViewer
                        baseSrc={`${api.defaults.baseURL}${activeItem.websiteImagePath}`}
                        diffSrc={`${api.defaults.baseURL}${activeItem.diffImagePath}`}
                        boxes={activeItem.boxes || []}
                      />
                    ) : null}

                    {activeTab === "text" ? (
                      <TextCompare
                        ocrLines={ocrLines}
                        comparisons={selectedComparisons}
                        ocrSummary={ocrSummary}
                        comparisonSummary={selectedComparisonSummary}
                      />
                    ) : null}

                    {activeTab === "issues" ? (
                      <div className="wtp-card p-4">
                        <div className="text-sm font-semibold text-slate-900">AI summary</div>
                        <div className="mt-2 text-sm text-slate-700">
                          {result.aiSummary?.headline || "Review mismatched regions."}
                        </div>
                        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                          {(result.aiSummary?.bullets || []).map((b) => (
                            <li key={b}>{b}</li>
                          ))}
                        </ul>
                        <div className="mt-4 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                            <div className="font-semibold text-slate-800">Text coverage</div>
                            <div className="mt-1">{ocrCoverageDisplay}</div>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                            <div className="font-semibold text-slate-800">Font drift</div>
                            <div className="mt-1">{typographyDriftCount}</div>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                            <div className="font-semibold text-slate-800">Layout drift</div>
                            <div className="mt-1">{spacingDriftCount}</div>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
                            <div className="font-semibold text-slate-800">Total comparisons</div>
                            <div className="mt-1">{result.items?.length || 0}</div>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border bg-slate-50 p-3 text-sm text-slate-600">
                  No comparison results yet.
                </div>
              )}
            </div>
          </SectionCard>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
