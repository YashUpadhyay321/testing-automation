import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import api from "../services/api";

function displayBrowserName(browser) {
  return browser === "webkit" ? "safari" : browser;
}

function labelFor(s) {
  const vp = s.viewport;
  return `${displayBrowserName(s.browser)} • ${vp.label} (${vp.width}x${vp.height})`;
}

export default function ScreenshotGrid({ screenshots }) {
  const safeShots = useMemo(() => (Array.isArray(screenshots) ? screenshots : []), [screenshots]);

  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [fitMode, setFitMode] = useState("fit"); // "fit" | "actual"
  const [zoom, setZoom] = useState(1);
  const [rotate, setRotate] = useState(0); // 0 | 90 | 180 | 270

  const fitScrollRef = useRef(null);
  const actualScrollRef = useRef(null);

  const byId = useMemo(() => {
    const m = new Map();
    for (const s of safeShots) m.set(s.id, s);
    return m;
  }, [safeShots]);

  const flat = safeShots;
  const active = activeId ? byId.get(activeId) : null;
  const activeIndex = active ? flat.findIndex((s) => s.id === active.id) : -1;
  const isMobileShot = Boolean(active?.viewport?.width && active.viewport.width <= 480);

  function openShot(id) {
    setActiveId(id);
    setOpen(true);
    setFitMode("fit");
    setZoom(1);
    setRotate(0);
  }

  useLayoutEffect(() => {
    if (!open) return;

    const el = fitMode === "fit" ? fitScrollRef.current : actualScrollRef.current;
    if (!el) return;

    // When switching between screenshots, keep the preview starting at the top.
    // Otherwise the scroll position carries over and looks like we "captured the wrong page".
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [open, activeId, fitMode]);

  useEffect(() => {
    if (!safeShots.length) return;

    const preload = safeShots.slice(0, 24);
    const timer = window.setTimeout(() => {
      preload.forEach((shot) => {
        const image = new Image();
        image.decoding = "async";
        image.src = `${api.defaults.baseURL}${shot.publicPath}`;
      });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [safeShots]);

  function close() {
    setOpen(false);
    setActiveId(null);
  }

  function next() {
    if (!flat.length) return;
    const i = activeIndex >= 0 ? activeIndex : 0;
    const n = (i + 1) % flat.length;
    setActiveId(flat[n].id);
    setOpen(true);
    setFitMode("fit");
    setZoom(1);
    setRotate(0);
  }

  function prev() {
    if (!flat.length) return;
    const i = activeIndex >= 0 ? activeIndex : 0;
    const p = (i - 1 + flat.length) % flat.length;
    setActiveId(flat[p].id);
    setOpen(true);
    setFitMode("fit");
    setZoom(1);
    setRotate(0);
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    }
    if (open) window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeId]);

  const groups = useMemo(() => {
    return safeShots.reduce((acc, s) => {
      const key = s.browser || "unknown";
      acc[key] = acc[key] || [];
      acc[key].push(s);
      return acc;
    }, {});
  }, [safeShots]);

  if (!safeShots.length) {
    return (
      <div className="rounded-lg border bg-slate-50 p-3 text-sm text-slate-600">
        No screenshots yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {open && active ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Close image"
            onClick={close}
          />

          <div className="relative w-full max-w-7xl">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/80 px-4 py-3 backdrop-blur">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">
                    {labelFor(active)}
                  </div>
                  <div className="truncate text-xs text-slate-300">
                    {activeIndex + 1} / {flat.length}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="hidden rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10 sm:inline-flex"
                    onClick={() => {
                      const url = `${api.defaults.baseURL}${active.publicPath}`;
                      window.open(url, "_blank", "noreferrer");
                    }}
                    title="Open image in a new tab"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
                    onClick={() => {
                      setFitMode((m) => (m === "fit" ? "actual" : "fit"));
                      setZoom(1);
                      setRotate(0);
                    }}
                    title={fitMode === "fit" ? "Show actual size" : "Fit to screen"}
                  >
                    {fitMode === "fit" ? "Actual" : "Fit"}
                  </button>
                  <button
                    type="button"
                    className="hidden rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10 sm:inline-flex"
                    onClick={() => setRotate((r) => (r + 90) % 360)}
                    title="Rotate 90°"
                    disabled={fitMode !== "actual"}
                  >
                    Rotate
                  </button>
                  <div className="hidden items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-sm text-white sm:flex">
                    <button
                      type="button"
                      className="rounded-md px-2 py-0.5 hover:bg-white/10 disabled:opacity-50"
                      onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))}
                      disabled={fitMode !== "actual"}
                      title="Zoom out"
                    >
                      −
                    </button>
                    <div className="w-12 text-center text-xs tabular-nums text-white/90">
                      {Math.round(zoom * 100)}%
                    </div>
                    <button
                      type="button"
                      className="rounded-md px-2 py-0.5 hover:bg-white/10 disabled:opacity-50"
                      onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.1) * 10) / 10))}
                      disabled={fitMode !== "actual"}
                      title="Zoom in"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
                    onClick={prev}
                    title="Previous"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
                    onClick={next}
                    title="Next"
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
                    onClick={close}
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="bg-slate-950 p-3">
                <div className="flex gap-3">
                  <aside className="hidden w-72 shrink-0 lg:block">
                    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-2">
                      <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Devices
                      </div>
                      <div className="max-h-[70vh] overflow-auto pr-1">
                        {flat.map((s) => {
                          const selected = s.id === activeId;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => openShot(s.id)}
                              className={[
                                "mb-1 w-full rounded-lg px-2 py-2 text-left text-sm",
                                selected
                                  ? "bg-white/10 text-white ring-1 ring-inset ring-white/10"
                                  : "text-slate-200 hover:bg-white/5",
                              ].join(" ")}
                            >
                              <div className="truncate font-medium">{labelFor(s)}</div>
                              <div className="mt-0.5 text-xs text-slate-400">
                                {s.viewport?.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </aside>

                  <div className="min-w-0 flex-1">
                        <div className="relative max-h-[82vh] overflow-hidden rounded-xl bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] [background-size:16px_16px]">
                          {fitMode === "fit" ? (
                        <div className="flex max-h-[82vh] items-start justify-center p-3">
                          {isMobileShot ? (
                            <div className="w-full max-w-[430px] px-3">
                              <div className="relative mx-auto w-[350px] rounded-[3.1rem] bg-gradient-to-b from-slate-500 via-slate-800 to-slate-950 p-[6px] shadow-[0_28px_75px_rgba(2,6,23,0.7)] ring-1 ring-white/15">
                                <div className="absolute -right-[2px] top-24 h-14 w-[3px] rounded-l-full bg-slate-400/60" />
                                <div className="absolute -left-[2px] top-20 h-11 w-[3px] rounded-r-full bg-slate-400/60" />
                                <div className="absolute -left-[2px] top-37 h-14 w-[3px] rounded-r-full bg-slate-400/60" />

                                <div className="relative overflow-hidden rounded-[2.75rem] bg-white shadow-inner">
                                  <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-2">
                                    <div className="h-6 w-30 rounded-full bg-black/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" />
                                  </div>

                                  <div
                                    ref={fitScrollRef}
                                    className="max-h-[73vh] overflow-y-auto overflow-x-hidden rounded-[2.75rem] bg-white pt-8 [&::-webkit-scrollbar]:hidden"
                                    style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                                  >
                                    <img
                                      className="block w-full bg-white"
                                      src={`${api.defaults.baseURL}${active.publicPath}`}
                                      alt={labelFor(active)}
                                      loading="eager"
                                      decoding="async"
                                    />
                                  </div>

                                  <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center">
                                    <div className="h-1.5 w-24 rounded-full bg-black/70" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="w-full max-w-[1320px]">
                              <div className="overflow-hidden rounded-2xl bg-slate-900 shadow-2xl ring-1 ring-white/10">
                                <div className="flex items-center gap-2 border-b border-white/10 bg-slate-900/70 px-4 py-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-yellow-300/80" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
                                  </div>
                                  <div className="ml-3 min-w-0 flex-1">
                                    <div className="truncate rounded-md bg-black/30 px-3 py-1 text-xs text-slate-200">
                                      Captured screenshot
                                    </div>
                                  </div>
                                </div>
                                <div
                                  ref={fitScrollRef}
                                  className="max-h-[76vh] overflow-auto bg-white"
                                >
                                  <img
                                    className="block w-full bg-white"
                                    src={`${api.defaults.baseURL}${active.publicPath}`}
                                    alt={labelFor(active)}
                                    loading="eager"
                                    decoding="async"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div ref={actualScrollRef} className="max-h-[82vh] overflow-auto p-3">
                          <img
                            className="block rounded-xl bg-white shadow-2xl"
                            style={{
                              transform: `scale(${zoom}) rotate(${rotate}deg)`,
                              transformOrigin: "top left",
                            }}
                            src={`${api.defaults.baseURL}${active.publicPath}`}
                            alt={labelFor(active)}
                            loading="eager"
                            decoding="async"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <aside className="hidden w-72 shrink-0 xl:block">
                    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3 text-sm text-slate-200">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Controls
                      </div>
                      <div className="mt-2 space-y-2 text-xs text-slate-300">
                        <div>
                          <div className="text-slate-400">Mode</div>
                          <div className="font-medium text-slate-100">
                            {fitMode === "fit" ? "Fit preview" : "Actual + zoom"}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Viewport</div>
                          <div className="font-medium text-slate-100">
                            {active?.viewport?.width}×{active?.viewport?.height}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Tip</div>
                          <div className="text-slate-200">
                            In <span className="font-mono">Fit</span> mode, scroll inside the frame to view full-page screenshots. Use{" "}
                            <span className="font-mono">Actual</span> to zoom/rotate.
                          </div>
                        </div>
                      </div>
                    </div>
                  </aside>
                </div>
              </div>

              <div className="border-t border-white/10 px-4 py-3 text-xs text-slate-300">
                Tips: <span className="font-mono">Esc</span> to close,{" "}
                <span className="font-mono">←</span>/<span className="font-mono">→</span>{" "}
                to navigate, scroll to inspect.
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {Object.entries(groups).map(([browser, items]) => (
        <section key={browser} className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">{browser}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                {items.length}
              </span>
            </div>
            <div className="text-xs text-slate-500">{items.length} screenshots</div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((s) => (
              <div
                key={s.id}
                className="group overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                  {labelFor(s)}
                  <span className="text-[11px] font-semibold text-slate-500 opacity-0 transition group-hover:opacity-100">
                    View
                  </span>
                </div>
                <button
                  type="button"
                  className="block w-full bg-slate-100"
                  title="Open image"
                  onClick={() => {
                    openShot(s.id);
                  }}
                >
                  <div className="relative h-64 w-full overflow-hidden bg-gradient-to-b from-slate-100 to-slate-50">
                    <div className="absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_20%_20%,rgba(148,163,184,0.16),transparent_35%),radial-gradient(circle_at_80%_0%,rgba(99,102,241,0.12),transparent_28%)]" />
                    <img
                      className="relative z-10 block h-64 w-full bg-transparent object-contain"
                      src={`${api.defaults.baseURL}${s.publicPath}`}
                      alt={labelFor(s)}
                      loading={flat.indexOf(s) < 6 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  </div>
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
