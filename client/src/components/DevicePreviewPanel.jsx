import { useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_PRESETS = [
  { key: "iphone-se", label: "iPhone SE", w: 375, h: 667 },
  { key: "iphone-14-pro", label: "iPhone 14 Pro", w: 393, h: 852 },
  { key: "iphone-15-pro-max", label: "iPhone 15 Pro Max", w: 430, h: 932 },
  { key: "pixel-7", label: "Pixel 7", w: 412, h: 915 },
  { key: "galaxy-s23", label: "Galaxy S23", w: 360, h: 780 },
  { key: "galaxy-fold", label: "Galaxy Fold (inner)", w: 673, h: 841 },
  { key: "ipad-mini", label: "iPad mini", w: 744, h: 1133 },
  { key: "ipad-pro-11", label: "iPad Pro 11″", w: 834, h: 1194 },
  { key: "laptop-13", label: "Laptop 13″", w: 1280, h: 800 },
  { key: "laptop", label: "Laptop", w: 1366, h: 768 },
  { key: "desktop", label: "Desktop", w: 1440, h: 900 },
  { key: "desktop-4k", label: "Desktop 4K", w: 1920, h: 1080 },
];

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

const CUSTOM_SIZE_KEY = "__custom_size__";

export default function DevicePreviewPanel({ url }) {
  const [presetKey, setPresetKey] = useState(DEFAULT_PRESETS[0].key);
  const [rotate, setRotate] = useState(false);
  const [scaleMode, setScaleMode] = useState("fit"); // fit | 100
  const [iframeKey, setIframeKey] = useState(0);
  const [fitScale, setFitScale] = useState(1);
  const [customW, setCustomW] = useState(390);
  const [customH, setCustomH] = useState(844);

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
    const w = rotate ? base.h : base.w;
    const h = rotate ? base.w : base.h;
    return { w, h };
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

    const ro = new ResizeObserver(() => compute());
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewport.w, viewport.h]);

  const canPreview = typeof url === "string" && url.trim().length > 0;
  const scale = scaleMode === "fit" ? fitScale : 1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Device</label>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
            value={presetKey}
            onChange={(e) => setPresetKey(e.target.value)}
          >
            {presets.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label} ({p.w}×{p.h})
              </option>
            ))}
          </select>

          {isCustomSize ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">W</label>
              <input
                className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                inputMode="numeric"
                value={customW}
                onChange={(e) => setCustomW(e.target.value)}
                onBlur={() => setCustomW(String(clamp(Number(customW) || 0, 200, 3000)))}
                aria-label="Custom width"
              />
              <label className="text-xs font-semibold text-slate-600">H</label>
              <input
                className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                inputMode="numeric"
                value={customH}
                onChange={(e) => setCustomH(e.target.value)}
                onBlur={() => setCustomH(String(clamp(Number(customH) || 0, 200, 3000)))}
                aria-label="Custom height"
              />
            </div>
          ) : null}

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
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="wtp-btn-ghost px-3 py-2" onClick={() => setIframeKey((k) => k + 1)}>
            Refresh
          </button>
          {canPreview ? (
            <a className="wtp-btn-ghost px-3 py-2 text-sm" href={url} target="_blank" rel="noreferrer">
              Open in new tab
            </a>
          ) : null}
        </div>
      </div>

      <div
        ref={stageRef}
        className="relative h-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50"
      >
        {!canPreview ? (
          <div className="grid h-full place-items-center p-6 text-center">
            <div>
              <div className="text-sm font-semibold text-slate-900">Enter a URL to preview</div>
              <div className="mt-1 text-sm text-slate-600">
                Some websites block embedding (X-Frame-Options / CSP). If the preview is blank, use “Open in new tab”.
              </div>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center p-3">
            <div
              className="rounded-[28px] border border-slate-200 bg-white shadow-sm"
              style={{
                width: viewport.w,
                height: viewport.h,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              <iframe
                key={iframeKey}
                title="Device preview"
                src={url}
                className="h-full w-full rounded-[28px]"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}
      </div>

      {canPreview ? (
        <div className="text-xs text-slate-500">
          Preview size: <span className="font-medium text-slate-700">{viewport.w}×{viewport.h}</span>, scale{" "}
          <span className="font-medium text-slate-700">{Math.round(scale * 100)}%</span>
        </div>
      ) : null}
    </div>
  );
}
