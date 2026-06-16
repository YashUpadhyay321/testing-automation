import { useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_PRESETS = [
  { key: "iphone-se", label: "iPhone SE", w: 375, h: 667 },
  { key: "iphone-14-pro", label: "iPhone 14 Pro", w: 393, h: 852 },
  { key: "iphone-15-pro-max", label: "iPhone 15 Pro Max", w: 430, h: 932 },
  { key: "pixel-7", label: "Pixel 7", w: 412, h: 915 },
  { key: "galaxy-s23", label: "Galaxy S23", w: 360, h: 780 },
  { key: "galaxy-fold", label: "Galaxy Fold (inner)", w: 673, h: 841 },
  { key: "ipad-mini", label: "iPad mini", w: 744, h: 1133 },
  { key: "ipad-pro-11", label: 'iPad Pro 11"', w: 834, h: 1194 },
  { key: "laptop-13", label: 'Laptop 13"', w: 1280, h: 800 },
  { key: "laptop", label: "Laptop", w: 1366, h: 768 },
  { key: "desktop", label: "Desktop", w: 1440, h: 900 },
  { key: "desktop-4k", label: "Desktop 4K", w: 1920, h: 1080 },
];

const BROWSERS = [
  { key: "chromium", label: "Chromium" },
  { key: "firefox", label: "Firefox" },
  { key: "webkit", label: "Safari (WebKit)" },
];

const CUSTOM_SIZE_KEY = "__custom_size__";

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export default function DevicePreviewPanel({ url }) {
  const [browser, setBrowser] = useState("chromium");
  const [presetKey, setPresetKey] = useState(DEFAULT_PRESETS[0].key);
  const [rotate, setRotate] = useState(false);
  const [scaleMode, setScaleMode] = useState("fit");
  const [iframeKey, setIframeKey] = useState(0);
  const [fitScale, setFitScale] = useState(1);
  const [customW, setCustomW] = useState(390);
  const [customH, setCustomH] = useState(844);
  const [resizeMode, setResizeMode] = useState(null);

  const stageRef = useRef(null);

  const presets = useMemo(() => {
    const customSize = { key: CUSTOM_SIZE_KEY, label: "Custom size", w: 390, h: 844 };
    return [...DEFAULT_PRESETS, customSize];
  }, []);

  const preset = useMemo(() => presets.find((p) => p.key === presetKey) || presets[0], [presets, presetKey]);
  const isCustomSize = presetKey === CUSTOM_SIZE_KEY;

  const customViewport = useMemo(() => {
    const w = clamp(Number(customW) || 0, 200, 3000);
    const h = clamp(Number(customH) || 0, 200, 3000);
    return { w, h };
  }, [customW, customH]);

  const viewport = useMemo(() => {
    const base = isCustomSize ? customViewport : preset;
    return {
      w: rotate ? base.h : base.w,
      h: rotate ? base.w : base.h,
    };
  }, [customViewport, isCustomSize, preset, rotate]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const compute = () => {
      const rect = el.getBoundingClientRect();
      const pad = 24;
      const availableW = Math.max(0, rect.width - pad);
      const availableH = Math.max(0, rect.height - pad);
      const scale = Math.min(availableW / viewport.w, availableH / viewport.h, 1);
      setFitScale(clamp(scale, 0.1, 1));
    };

    compute();

    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewport.w, viewport.h]);

  useEffect(() => {
    if (!resizeMode) return undefined;

    const onMove = (event) => {
      const el = stageRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const nextW = clamp(Math.round(event.clientX - rect.left), 240, 2600);
      const nextH = clamp(Math.round(event.clientY - rect.top), 240, 1800);

      setPresetKey(CUSTOM_SIZE_KEY);
      setScaleMode("fit");

      if (resizeMode === "w") {
        setCustomW(nextW);
      } else {
        setCustomW(nextW);
        setCustomH(nextH);
      }
    };

    const onUp = () => {
      setResizeMode(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => onUp();
  }, [resizeMode]);

  const canPreview = typeof url === "string" && url.trim().length > 0;
  const scale = scaleMode === "fit" ? fitScale : 1;
  const browserLabel = BROWSERS.find((item) => item.key === browser)?.label || "Browser";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Browser</span>
            <select
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
              value={browser}
              onChange={(e) => setBrowser(e.target.value)}
              aria-label="Browser"
            >
              {BROWSERS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>

            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Device</span>
            <select
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
              value={presetKey}
              onChange={(e) => setPresetKey(e.target.value)}
              aria-label="Device"
            >
              {presets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} ({p.w}x{p.h})
                </option>
              ))}
            </select>

            {isCustomSize ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">W</label>
                <input
                  className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                  inputMode="numeric"
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  onBlur={() => setCustomW(String(clamp(Number(customW) || 0, 200, 3000)))}
                  aria-label="Custom width"
                />
                <label className="text-xs font-semibold text-slate-600">H</label>
                <input
                  className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                  inputMode="numeric"
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  onBlur={() => setCustomH(String(clamp(Number(customH) || 0, 200, 3000)))}
                  aria-label="Custom height"
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="wtp-btn-ghost px-3 py-2" onClick={() => setRotate((v) => !v)}>
              {rotate ? "Portrait" : "Landscape"}
            </button>
            <button
              type="button"
              className="wtp-btn-ghost px-3 py-2"
              onClick={() => setScaleMode((m) => (m === "fit" ? "100" : "fit"))}
            >
              Scale: {scaleMode === "fit" ? "Fit" : "100%"}
            </button>
            <button type="button" className="wtp-btn-ghost px-3 py-2" onClick={() => setIframeKey((k) => k + 1)}>
              Refresh
            </button>
            {canPreview ? (
              <a className="wtp-btn-primary px-3 py-2 text-sm" href={url} target="_blank" rel="noreferrer">
                Open in new tab
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <div
        ref={stageRef}
        className="relative h-[620px] overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_top,_rgba(79,70,229,0.08),_transparent_38%),linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)]"
      >
        {!canPreview ? (
          <div className="grid h-full place-items-center p-6 text-center">
            <div className="max-w-sm">
              <div className="text-sm font-semibold text-slate-900">Enter a URL to preview</div>
              <div className="mt-1 text-sm text-slate-600">
                Some websites block embedding. If the preview is blank, use Open in new tab.
              </div>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center p-4">
            <div className="rounded-[28px] border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.14)]">
              <div className="flex h-10 items-center justify-between border-b border-slate-200 px-4">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </div>
                <div className="text-xs font-medium text-slate-500">
                  {browserLabel} • {viewport.w}x{viewport.h} • {Math.round(scale * 100)}%
                </div>
              </div>
              <div
                style={{
                  width: viewport.w,
                  height: viewport.h,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                <iframe
                  key={`${iframeKey}-${browser}`}
                  title="Device preview"
                  src={url}
                  className="h-full w-full rounded-b-[28px]"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {canPreview ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2 shadow-sm">
          <button
            type="button"
            className="flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm"
            style={{ touchAction: "none" }}
            onPointerDown={(event) => {
              event.preventDefault();
              setResizeMode("w");
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
          >
            <span className="text-sm leading-none">↔</span>
            Drag width
          </button>

          <button
            type="button"
            className="flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm"
            style={{ touchAction: "none" }}
            onPointerDown={(event) => {
              event.preventDefault();
              setResizeMode("both");
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
          >
            <span className="text-sm leading-none">↕</span>
            Drag size
          </button>
        </div>
      ) : null}

      {canPreview ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>
            Preview size: <span className="font-medium text-slate-700">{viewport.w}x{viewport.h}</span>
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            Scale {Math.round(scale * 100)}%
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            Browser {browserLabel}
          </span>
        </div>
      ) : null}
    </div>
  );
}
