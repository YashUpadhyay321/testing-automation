import { useLocation, useNavigate, Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { startTest } from "../services/api";
import SectionCard from "../components/SectionCard";
import { normalizeHttpUrl } from "../utils/normalizeUrl";
import { saveTestRun } from "../utils/testHistory";
import { runTemplates } from "../utils/runTemplates";

const loadingSteps = [
  {
    title: "Preparing browsers",
    detail: "Opening the selected browser sessions and viewports.",
  },
  {
    title: "Loading the site",
    detail: "Waiting for the page to become ready for capture.",
  },
  {
    title: "Capturing screenshots",
    detail: "Taking responsive screenshots for each selected viewport.",
  },
  {
    title: "Saving the run",
    detail: "Writing screenshots, issues, and metadata to storage.",
  },
];

export default function NewTest() {
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [activeRuns, setActiveRuns] = useState([]);

  const [browsers, setBrowsers] = useState({
    chromium: false,
    firefox: false,
    webkit: false,
  });

  const [viewports, setViewports] = useState({
    mobile: false,
    tablet: false,
    desktop: false,
    "iphone-14": false,
    "iphone-14-pro-max": false,
    "pixel-7": false,
    "galaxy-s22": false,
    "ipad-10": false,
  });

  const [customVp, setCustomVp] = useState({ label: "", width: "", height: "" });
  const [customViewports, setCustomViewports] = useState([]);

  const [advanced, setAdvanced] = useState({
    slowMs: 2000,
    blockThirdPartyResources: false,
    fullPage: true,
  });
  const [mode, setMode] = useState("balanced");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [showProgressModal, setShowProgressModal] = useState(true);

  function applyMode(nextMode) {
    setMode(nextMode);
    if (nextMode === "fast") {
      setAdvanced({ slowMs: 1200, blockThirdPartyResources: true, fullPage: false });
      return;
    }
    if (nextMode === "accurate") {
      setAdvanced({ slowMs: 2500, blockThirdPartyResources: false, fullPage: true });
      return;
    }
    setAdvanced({ slowMs: 2000, blockThirdPartyResources: true, fullPage: true });
  }

  function applyPresetTemplate(template) {
    if (!template) return;
    if (template.name) setName(template.name);
    setBrowsers({
      chromium: template.browsers.includes("chromium"),
      firefox: template.browsers.includes("firefox"),
      webkit: template.browsers.includes("webkit"),
    });
    setViewports({
      mobile: template.viewports.includes("mobile"),
      tablet: template.viewports.includes("tablet"),
      desktop: template.viewports.includes("desktop"),
      "iphone-14": template.viewports.includes("iphone-14"),
      "iphone-14-pro-max": template.viewports.includes("iphone-14-pro-max"),
      "pixel-7": template.viewports.includes("pixel-7"),
      "galaxy-s22": template.viewports.includes("galaxy-s22"),
      "ipad-10": template.viewports.includes("ipad-10"),
    });
    setCustomViewports(Array.isArray(template.customViewports) ? template.customViewports : []);
    if (template.advanced && typeof template.advanced === "object") {
      setAdvanced((prev) => ({ ...prev, ...template.advanced }));
    }
    setMode(template.mode || "balanced");
  }

  useEffect(() => {
    const template = location.state?.template;
    if (!template) return;

    if (typeof template.name === "string") setName(template.name);
    if (typeof template.url === "string") setUrl(template.url);

    if (Array.isArray(template.browsers)) {
      setBrowsers({
        chromium: template.browsers.includes("chromium"),
        firefox: template.browsers.includes("firefox"),
        webkit: template.browsers.includes("webkit"),
      });
    }

    if (Array.isArray(template.viewports)) {
      setViewports({
        mobile: template.viewports.includes("mobile"),
        tablet: template.viewports.includes("tablet"),
        desktop: template.viewports.includes("desktop"),
        "iphone-14": template.viewports.includes("iphone-14"),
        "iphone-14-pro-max": template.viewports.includes("iphone-14-pro-max"),
        "pixel-7": template.viewports.includes("pixel-7"),
        "galaxy-s22": template.viewports.includes("galaxy-s22"),
        "ipad-10": template.viewports.includes("ipad-10"),
      });
    }

    if (Array.isArray(template.customViewports)) {
      setCustomViewports(
        template.customViewports
          .filter((viewport) => viewport && Number.isFinite(Number(viewport.width)) && Number.isFinite(Number(viewport.height)))
          .map((viewport) => ({
            label: String(viewport.label || `Custom ${viewport.width} x ${viewport.height}`),
            width: Math.round(Number(viewport.width)),
            height: Math.round(Number(viewport.height)),
          }))
      );
    }

    if (template.advanced && typeof template.advanced === "object") {
      setAdvanced((prev) => ({ ...prev, ...template.advanced }));
    }

    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const selectedBrowsers = Object.entries(browsers)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const selectedViewports = Object.entries(viewports)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const runCount = useMemo(() => {
    return selectedBrowsers.length * (selectedViewports.length + customViewports.length);
  }, [selectedBrowsers.length, selectedViewports.length, customViewports.length]);

  const pendingRuns = useMemo(
    () => activeRuns.filter((run) => run.status === "starting" || run.status === "running"),
    [activeRuns]
  );
  const finishedRuns = useMemo(
    () => activeRuns.filter((run) => run.status === "completed" || run.status === "failed"),
    [activeRuns]
  );

  function updateRun(clientId, patch) {
    setActiveRuns((prev) => prev.map((run) => (run.clientId === clientId ? { ...run, ...patch } : run)));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoadingStage(0);
    setShowProgressModal(true);

    const clientId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `run-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const startedAt = new Date().toISOString();
    const label = `${name?.trim() || normalizeHttpUrl(url) || "New test"} · ${new Date(startedAt).toLocaleTimeString(
      undefined,
      {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }
    )}`;

    setActiveRuns((prev) => [
      {
        clientId,
        label,
        status: "starting",
        runId: "",
        error: "",
        startedAt,
      },
      ...prev,
    ]);

    try {
      const finalUrl = normalizeHttpUrl(url);
      const data = await startTest({
        name,
        url: finalUrl,
        options: {
          browsers: selectedBrowsers,
          viewports: [
            ...selectedViewports,
            ...customViewports.map((v) => ({
              label: v.label,
              width: v.width,
              height: v.height,
            })),
          ],
          slowMs: advanced.slowMs,
          blockThirdPartyResources: advanced.blockThirdPartyResources,
          fullPage: advanced.fullPage,
        },
      });
      if (data?.status === "failed") {
        saveTestRun(data);
        updateRun(clientId, {
          status: "failed",
          runId: data?.id || "",
          error: data?.error || "Test failed to run.",
          finishedAt: new Date().toISOString(),
        });
        setError(data?.error || "Test failed to run. Try again or reduce browsers/viewports.");
        return;
      }
      saveTestRun(data);
      updateRun(clientId, {
        status: "completed",
        runId: data?.id || "",
        error: "",
        finishedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to start test";
      updateRun(clientId, {
        status: "failed",
        runId: "",
        error: msg,
        finishedAt: new Date().toISOString(),
      });
      if (String(msg).toLowerCase().includes("timeout")) {
        setError(
          "Test is taking longer than expected. Please try again with fewer browsers/viewports, or wait and refresh Dashboard."
        );
      } else {
        setError(msg);
      }
    }
  }

  useEffect(() => {
    if (!pendingRuns.length) {
      setLoadingStage(0);
      if (activeRuns.length) {
        setLoadingStage(loadingSteps.length - 1);
      }
      return undefined;
    }

    const timers = loadingSteps.map((_, index) =>
      window.setTimeout(() => {
        setLoadingStage(index);
      }, index * 1200)
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [activeRuns.length, pendingRuns.length]);

  function toggleBrowser(key) {
    setBrowsers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleViewport(key) {
    setViewports((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function setAdvancedField(key, value) {
    setAdvanced((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="space-y-6 pb-6">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-indigo-50/60 p-5 shadow-sm">
        <div className="pointer-events-none absolute -right-14 -top-10 h-28 w-28 rounded-full bg-indigo-100/50 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-12 h-24 w-24 rounded-full bg-sky-100/40 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-700 ring-1 ring-inset ring-indigo-100">
              New Test
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              Build a run
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Choose browsers, viewports, and start a run
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Pick a test setup, add custom sizes if needed, and launch the run from one place.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
              Responsive checks
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
              Full-page capture
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
              Custom viewport
            </span>
          </div>
        </div>
      </section>

      <form onSubmit={onSubmit}>
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm sm:px-6">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-700">
                Runs: <span className="text-slate-900">{runCount}</span>{" "}
                <span className="font-normal text-slate-500">
                  ({selectedBrowsers.length} browsers x {selectedViewports.length + customViewports.length} viewports)
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Tip: If the page needs login, results may capture the login screen.
              </div>
            </div>

            <button
              className="wtp-btn-primary"
              type="submit"
              disabled={
                !url.trim() ||
                selectedBrowsers.length === 0 ||
                selectedViewports.length + customViewports.length === 0
              }
            >
              {activeRuns.length > 0 ? `Running... (${activeRuns.length})` : "Start Test"}
            </button>
          </div>
        </div>

        <div className="space-y-6">
            <SectionCard
              title="Preset templates"
              description="One-click setups to get you started faster."
              className="p-3 sm:p-4"
            >
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {runTemplates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                    onClick={() => applyPresetTemplate(template)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{template.name}</div>
                        <div className="mt-1 text-xs leading-5 text-slate-600">{template.description}</div>
                      </div>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                        {template.mode || "balanced"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-100">
                        {template.browsers.length} browsers
                      </span>
                      <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100">
                        {template.viewports.length} viewports
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">
                        Apply
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Basics" description="Name the run and provide the URL to test." className="p-3 sm:p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Test Name</label>
                  <input
                    className="wtp-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Homepage smoke test"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Optional. If empty, we use the website hostname.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">Website URL</label>
                  <input
                    className="wtp-input"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onBlur={() => {
                      if (url.trim()) setUrl(normalizeHttpUrl(url));
                    }}
                    placeholder="https://example.com"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Tip: you can type <span className="font-medium">example.com</span> — we&apos;ll add{" "}
                    <span className="font-medium">https://</span> automatically.
                  </p>
                </div>
              </div>
            </SectionCard>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
                <div className="text-xs font-semibold text-slate-500">Total runs</div>
                <div className="mt-1 text-xl font-semibold text-slate-900">{runCount}</div>
                <div className="mt-1 text-[11px] text-slate-500">browsers x viewports</div>
              </div>
              <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
                <div className="text-xs font-semibold text-slate-500">Slow threshold</div>
                <div className="mt-1 text-xl font-semibold text-slate-900">{advanced.slowMs}ms</div>
                <div className="mt-1 text-[11px] text-slate-500">for Network tab</div>
              </div>
              <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
                <div className="text-xs font-semibold text-slate-500">Full page</div>
                <div className="mt-1 text-xl font-semibold text-slate-900">
                  {advanced.fullPage ? "On" : "Off"}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">screenshot mode</div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard
                title="Browsers"
                description="Choose which browsers to run."
                className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 shadow-sm p-3 sm:p-4"
                right={
                  <div className="text-xs text-slate-500">
                    Selected: <span className="font-semibold text-slate-900">{selectedBrowsers.length}</span>
                  </div>
                }
              >
                <div className="grid gap-1.5">
                  {[
                    { key: "chromium", label: "Chromium", note: "Chrome-like", tag: "Recommended" },
                    { key: "firefox", label: "Firefox", note: "Gecko engine", tag: "Recommended" },
                    { key: "webkit", label: "Safari (WebKit)", note: "Safari engine", tag: "Recommended" },
                  ].map((b) => (
                    <label
                      key={b.key}
                      className={[
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition",
                        browsers[b.key] ? "border-indigo-200 bg-indigo-50" : "bg-white hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-sm font-semibold leading-5 text-slate-900">{b.label}</div>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-100">
                            {b.tag}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">{b.note}</div>
                      </div>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-indigo-600"
                        checked={browsers[b.key]}
                        onChange={() => toggleBrowser(b.key)}
                      />
                    </label>
                  ))}
                </div>
              </SectionCard>

              <section className="wtp-card rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">Viewports</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Run responsive screenshots for these sizes (responsive + device presets + custom).
                    </p>
                  </div>
                  <div className="text-xs text-slate-500">
                    Selected: <span className="font-semibold text-slate-900">{selectedViewports.length + customViewports.length}</span>
                  </div>
                </div>

                <div className="mt-3 w-full rounded-xl border bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Custom viewport</div>
                      <div className="text-[11px] text-slate-600">Add your own width/height.</div>
                    </div>
                    <button
                      type="button"
                      className="wtp-btn-ghost px-3 py-2"
                      onClick={() => {
                        const width = Number(customVp.width);
                        const height = Number(customVp.height);
                        if (!Number.isFinite(width) || !Number.isFinite(height)) return;
                        if (width < 20 || height < 20) return;
                        if (width > 4000 || height > 4000) return;
                        const label = (customVp.label || `Custom ${width} x ${height}`).trim();
                        setCustomViewports((prev) => [
                          ...prev,
                          { label, width: Math.round(width), height: Math.round(height) },
                        ]);
                        setCustomVp({ label: "", width: "", height: "" });
                      }}
                    >
                      Add
                    </button>
                  </div>

                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Label</label>
                      <input
                        className="wtp-input"
                        placeholder="e.g. 1080p desktop"
                        value={customVp.label}
                        onChange={(e) => setCustomVp((p) => ({ ...p, label: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Width</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={20}
                        placeholder="1440"
                        value={customVp.width}
                        onChange={(e) => setCustomVp((p) => ({ ...p, width: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Height</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={20}
                        placeholder="900"
                        value={customVp.height}
                        onChange={(e) => setCustomVp((p) => ({ ...p, height: e.target.value }))}
                      />
                    </div>
                  </div>

                  {customViewports.length ? (
                    <div className="mt-2 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-700">Custom list</div>
                      <div className="flex flex-wrap gap-2">
                        {customViewports.map((v, idx) => (
                          <span
                            key={`${v.label}:${v.width}:${v.height}:${idx}`}
                            className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                          >
                            {v.label} ({v.width} x {v.height})
                            <button
                              type="button"
                              className="text-slate-500 hover:text-slate-700"
                              onClick={() => setCustomViewports((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label="Remove custom viewport"
                            >
                              x
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="mt-3">
                  <div className="h-64 overflow-y-scroll overflow-x-hidden pr-2">
                    <div className="grid w-full gap-2">
                      {[
                        { key: "mobile", label: "Mobile", size: "375 x 667", group: "Responsive" },
                        { key: "tablet", label: "Tablet", size: "768 x 1024", group: "Responsive" },
                        { key: "desktop", label: "Desktop", size: "1440 x 900", group: "Responsive" },
                        { key: "iphone-14", label: "iPhone 14", size: "390 x 844", group: "Devices" },
                        { key: "iphone-14-pro-max", label: "iPhone 14 Pro Max", size: "430 x 932", group: "Devices" },
                        { key: "pixel-7", label: "Pixel 7", size: "412 x 915", group: "Devices" },
                        { key: "galaxy-s22", label: "Galaxy S22", size: "360 x 780", group: "Devices" },
                        { key: "ipad-10", label: "iPad (10th gen)", size: "820 x 1180", group: "Devices" },
                      ].map((v) => (
                        <label
                          key={v.key}
                          className={[
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition",
                            viewports[v.key] ? "border-indigo-200 bg-indigo-50" : "bg-white hover:bg-slate-50",
                          ].join(" ")}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="text-sm font-semibold leading-5 text-slate-900">{v.label}</div>
                              {v.group ? (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                  {v.group}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-600">{v.size}</div>
                          </div>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-indigo-600"
                            checked={viewports[v.key]}
                            onChange={() => toggleViewport(v.key)}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <section className="wtp-card rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 text-left"
                onClick={() => setAdvancedOpen((prev) => !prev)}
                aria-expanded={advancedOpen}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">Advanced</div>
                  <div className="mt-1 text-xs text-slate-600">Optional settings for better diagnostics.</div>
                </div>
                <span
                  className={[
                    "inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-transform",
                    advancedOpen ? "rotate-180" : "rotate-0",
                  ].join(" ")}
                  aria-hidden="true"
                >
                  ▾
                </span>
              </button>

              {advancedOpen ? (
                <div className="mt-4 grid gap-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-slate-700">Run mode</label>
                      <select
                        className="wtp-input bg-white"
                        value={mode}
                        onChange={(e) => applyMode(e.target.value)}
                      >
                        <option value="fast">Fast</option>
                        <option value="balanced">Balanced</option>
                        <option value="accurate">Accurate</option>
                      </select>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Fast reduces waiting. Balanced keeps a good default. Accurate is slower but more complete.
                      </p>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                      <div>
                        <div className="text-sm font-semibold leading-5 text-slate-900">Full-page screenshots</div>
                        <div className="text-[11px] text-slate-600">Capture the entire page (not just the viewport).</div>
                      </div>
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 accent-indigo-600"
                        checked={advanced.fullPage}
                        onChange={() => setAdvancedField("fullPage", !advanced.fullPage)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-slate-700">Slow request threshold (ms)</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={0}
                        step={100}
                        value={advanced.slowMs}
                        onChange={(e) => setAdvancedField("slowMs", Number(e.target.value))}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Responses slower than this show up in <span className="font-medium">Network</span>.
                      </p>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-xl border p-2.5">
                      <div>
                        <div className="text-sm font-semibold leading-5 text-slate-900">Block third-party resources</div>
                        <div className="text-[11px] text-slate-600">
                          Skip external assets like ads, trackers, and embeds.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 accent-indigo-600"
                        checked={advanced.blockThirdPartyResources}
                        onChange={() => setAdvancedField("blockThirdPartyResources", !advanced.blockThirdPartyResources)}
                      />
                    </div>
                  </div>
                </div>
              ) : null}
            </section>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                {error}
              </div>
            ) : null}
          </div>
      </form>

      {activeRuns.length > 0 && showProgressModal
        ? createPortal(
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
              <div className="relative w-full max-w-xl overflow-hidden rounded-[28px] border border-slate-200 bg-white/95 p-6 shadow-2xl">
                <div className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-indigo-100/70 blur-3xl" />
                <div className="pointer-events-none absolute -left-12 -bottom-12 h-32 w-32 rounded-full bg-sky-100/60 blur-3xl" />

                <div className="relative">
                  <div className="flex items-start gap-4">
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 shadow-lg">
                      <div className="absolute inset-0 rounded-2xl bg-white/10 animate-pulse" />
                      <div className="flex items-end gap-1.5">
                        <span className="h-3 w-2.5 rounded-full bg-white/90 animate-bounce [animation-delay:-0.18s]" />
                        <span className="h-5 w-2.5 rounded-full bg-white animate-bounce [animation-delay:-0.08s]" />
                        <span className="h-4 w-2.5 rounded-full bg-white/90 animate-bounce" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700">
                        {pendingRuns.length ? "Running test" : "Runs completed"}
                      </div>
                      <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                        {pendingRuns.length ? "We're working on your run" : "All runs are complete"}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {pendingRuns.length
                          ? "Capturing screenshots, collecting issues, and saving everything so you can review it right after."
                          : "Every run has finished. You can open individual results below."}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ml-auto inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
                      onClick={() => setShowProgressModal(false)}
                    >
                      Hide
                    </button>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                    <div className="h-2 w-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-500 transition-all duration-500 animate-pulse"
                        style={{
                          width: `${Math.min(
                            100,
                            (((pendingRuns.length ? loadingStage : loadingSteps.length - 1) + 1) / loadingSteps.length) * 100
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="grid gap-2 p-4">
                      {loadingSteps.map((step, index) => {
                        const stage = pendingRuns.length ? loadingStage : loadingSteps.length - 1;
                        const active = pendingRuns.length && index === stage;
                        const done = index < stage || !pendingRuns.length;

                        return (
                          <div
                            key={step.title}
                            className={[
                              "flex items-start gap-3 rounded-xl border px-3 py-2.5 transition duration-300",
                              done
                                ? "border-emerald-200 bg-emerald-50/70"
                                : active
                                  ? "border-indigo-200 bg-indigo-50"
                                  : "border-slate-200 bg-white",
                            ].join(" ")}
                          >
                            <div
                              className={[
                                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-all duration-300",
                                done
                                  ? "bg-emerald-500 text-white"
                                  : active
                                    ? "bg-indigo-600 text-white animate-pulse shadow-[0_0_0_6px_rgba(79,70,229,0.12)]"
                                    : "bg-slate-200 text-slate-600",
                              ].join(" ")}
                            >
                              {done ? "?" : index + 1}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900">{step.title}</div>
                              <div className="text-xs leading-5 text-slate-600">{step.detail}</div>
                              {active ? (
                                <div className="mt-2 flex items-center gap-1.5">
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.2s]" />
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.1s]" />
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce" />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">Active runs</div>
                        <div className="text-xs text-slate-600">
                          Each submission is tracked separately with its own result link.
                        </div>
                      </div>
                      <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                        {activeRuns.length} total
                      </span>
                    </div>

                    <div className="mt-3 space-y-2">
                      {activeRuns.map((run, index) => {
                        const tone =
                          run.status === "completed"
                            ? "border-emerald-200 bg-emerald-50"
                            : run.status === "failed"
                              ? "border-rose-200 bg-rose-50"
                              : "border-indigo-200 bg-white";
                        return (
                          <div key={run.clientId} className={`rounded-xl border px-3 py-2.5 ${tone}`}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900">
                                  Run {activeRuns.length - index}: {run.label}
                                </div>
                                <div className="mt-1 text-xs text-slate-600">
                                  {run.status === "starting"
                                    ? "Starting test"
                                    : run.status === "completed"
                                      ? "Finished successfully"
                                      : run.status === "failed" ? `Failed: ${run.error || "Unknown error"}` : "Running test"}
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-2">
                                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                  {run.status}
                                </span>
                                {run.status === "completed" && run.runId ? (
                                  <Link
                                    to={`/results/${run.runId}`}
                                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                                  >
                                    Open result
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {activeRuns.length > 0 && !showProgressModal ? (
        createPortal(
          <div className="fixed bottom-4 right-4 z-[255]">
            <button
              type="button"
              onClick={() => setShowProgressModal(true)}
              className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-lg shadow-indigo-200/40 transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500 animate-pulse" />
              Run in progress — show details
            </button>
          </div>,
          document.body
        )
      ) : null}
    </div>
  );
}


