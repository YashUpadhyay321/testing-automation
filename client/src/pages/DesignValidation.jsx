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
          "wtp-card-soft group relative flex min-h-36 cursor-pointer items-center justify-center overflow-hidden border-dashed p-4 transition",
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
          <div className="text-center">
            <div className="text-sm font-semibold text-slate-900">
              Upload design image
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Drag & drop PNG/JPG/JPEG/WEBP here, or click to browse.
            </div>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
              Max 15MB
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">
                {file.name}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
              </div>
            </div>
            <div className="flex items-center gap-2">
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
        )}

        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Design preview"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.10] blur-[0.5px] transition group-hover:opacity-[0.14]"
          />
        ) : null}
      </div>

      {preparing ? (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader />
          Preparing image…
        </div>
      ) : null}
    </div>
  );
}

function ImageCompare({ designSrc, websiteSrc, slider, onSliderChange }) {
  return (
    <div className="wtp-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-2">
        <div className="text-xs font-semibold text-slate-700">Design vs Website</div>
        <div className="text-xs text-slate-600">Drag slider</div>
      </div>

      <div className="relative bg-white">
        <img
          src={websiteSrc}
          alt="Website screenshot"
          className="block h-[420px] w-full object-contain"
          loading="lazy"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
        >
          <img
            src={designSrc}
            alt="Design image"
            className="block h-[420px] w-full object-contain"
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

function DiffViewer({ diffSrc, boxes }) {
  const imgRef = useRef(null);
  const [dims, setDims] = useState({ naturalWidth: 0, naturalHeight: 0, clientWidth: 0, clientHeight: 0 });

  useEffect(() => {
    function update() {
      const img = imgRef.current;
      if (!img) return;
      setDims({
        naturalWidth: img.naturalWidth || 0,
        naturalHeight: img.naturalHeight || 0,
        clientWidth: img.clientWidth || 0,
        clientHeight: img.clientHeight || 0,
      });
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const scaleX = dims.naturalWidth ? dims.clientWidth / dims.naturalWidth : 1;
  const scaleY = dims.naturalHeight ? dims.clientHeight / dims.naturalHeight : 1;

  return (
    <div className="wtp-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-2">
        <div className="text-xs font-semibold text-slate-700">Diff</div>
        <div className="text-xs text-slate-600">
          Highlighted regions: {boxes?.length || 0}
        </div>
      </div>

      <div className="relative bg-white">
        <img
          ref={imgRef}
          src={diffSrc}
          alt="Diff screenshot"
          className="block h-[420px] w-full object-contain"
          loading="lazy"
          onLoad={() => {
            const img = imgRef.current;
            if (!img) return;
            setDims({
              naturalWidth: img.naturalWidth || 0,
              naturalHeight: img.naturalHeight || 0,
              clientWidth: img.clientWidth || 0,
              clientHeight: img.clientHeight || 0,
            });
          }}
        />

        {/* Overlay boxes (scaled to displayed size) */}
        <div className="pointer-events-none absolute inset-0">
          {(boxes || []).map((b, idx) => (
            <div
              key={`${b.x}:${b.y}:${b.width}:${b.height}:${idx}`}
              className="absolute rounded-md border-2 border-rose-500/80 bg-rose-500/10"
              style={{
                left: `${b.x * scaleX}px`,
                top: `${b.y * scaleY}px`,
                width: `${b.width * scaleX}px`,
                height: `${b.height * scaleY}px`,
              }}
            />
          ))}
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
                Tip: you can paste <span className="font-medium">example.com</span> — we’ll add{" "}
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
                Capturing screenshots and comparing pixels…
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
            description={`Average match: ${formatPct(result.summary?.matchPercent)} • Browsers: ${Object.keys(grouped).length}`}
          >
            <div className="grid gap-3 md:grid-cols-3">
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Average match</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {formatPct(result.summary?.matchPercent)}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Total comparisons</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {result.items?.length || 0}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-600">Recommendation</div>
                <div className="mt-2 text-sm text-slate-800">
                  {result.aiSummary?.headline || "Review diffs per viewport/browser."}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Results"
            description="Switch browser and viewport, then review compare/diff/issues."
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
                          {displayBrowserName(activeBrowser)} •{" "}
                          {(activeItem.viewport?.label || activeItem.viewport_label) ?? "-"}
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          {activeItem.viewport?.width}×{activeItem.viewport?.height}
                        </div>
                      </div>
                      <PassFailBadge matchPercent={activeItem.matchPercent} />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="wtp-card p-3">
                        <div className="text-xs font-semibold text-slate-600">Match</div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {formatPct(activeItem.matchPercent)}
                        </div>
                      </div>
                      <div className="wtp-card p-3">
                        <div className="text-xs font-semibold text-slate-600">Mismatch</div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {formatPct(activeItem.mismatchPercent)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <Tabs
                        tabs={[
                          { key: "compare", label: "Compare" },
                          { key: "diff", label: "Diff", count: activeItem.boxes?.length || 0 },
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
                              className="rounded-lg border bg-white p-3 text-sm"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="font-semibold text-slate-900">{it.type}</div>
                                <span className="wtp-badge-muted">{it.severity}</span>
                              </div>
                              <div className="mt-1 text-sm text-slate-700">{it.message}</div>
                            </div>
                          ))
                        ) : (
                          <div className="rounded-lg border bg-white p-3 text-sm text-slate-600">
                            No issues detected by heuristics.
                          </div>
                        )}
                      </div>
                    ) : null}

                    <div className="mt-5 text-xs text-slate-500">
                      Tip: This is pixel-level comparison. Font rendering and anti-aliasing
                      differences are common across browsers.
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
                        diffSrc={`${api.defaults.baseURL}${activeItem.diffImagePath}`}
                        boxes={activeItem.boxes || []}
                      />
                    ) : null}

                    {activeTab === "issues" ? (
                      <div className="wtp-card p-4">
                        <div className="text-sm font-semibold text-slate-900">AI Summary</div>
                        <div className="mt-2 text-sm text-slate-700">
                          {result.aiSummary?.headline || "Review mismatched regions."}
                        </div>
                          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                            {(result.aiSummary?.bullets || []).map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border bg-slate-50 p-3 text-sm text-slate-600">
                  No comparisons found.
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
