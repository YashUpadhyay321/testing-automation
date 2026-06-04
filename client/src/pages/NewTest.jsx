import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { startTest } from "../services/api";
import Loader from "../components/Loader";
import SectionCard from "../components/SectionCard";
import { normalizeHttpUrl } from "../utils/normalizeUrl";

export default function NewTest() {
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
    requestTimeoutMs: 45_000,
    blockThirdPartyResources: false,
    fullPage: true,
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);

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

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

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
          requestTimeoutMs: advanced.requestTimeoutMs,
          blockThirdPartyResources: advanced.blockThirdPartyResources,
          fullPage: advanced.fullPage,
        },
      });
      if (data?.status === "failed") {
        setError(data?.error || "Test failed to run. Try again or reduce browsers/viewports.");
        return;
      }
      navigate("/dashboard", { state: { justCreatedId: data.id } });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to start test";
      if (String(msg).toLowerCase().includes("timeout")) {
        setError(
          "Test is taking longer than expected. Please try again with fewer browsers/viewports, or wait and refresh Dashboard."
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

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
                loading ||
                !url.trim() ||
                selectedBrowsers.length === 0 ||
                selectedViewports.length + customViewports.length === 0
              }
            >
              {loading ? <Loader /> : null}
              Start Test
            </button>
          </div>
        </div>

        <fieldset disabled={loading}>
          <div className="space-y-6">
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
                      <label className="text-xs font-semibold text-slate-700">Slow request threshold (ms)</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={20}
                        step={100}
                        value={advanced.slowMs}
                        onChange={(e) => setAdvancedField("slowMs", Number(e.target.value))}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Responses slower than this show up in <span className="font-medium">Network</span>.
                      </p>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700">Request timeout (ms)</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={1000}
                        step={1000}
                        value={advanced.requestTimeoutMs}
                        onChange={(e) => setAdvancedField("requestTimeoutMs", Number(e.target.value))}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Used for page navigation and waiting before a capture starts.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="flex items-start justify-between gap-3 rounded-xl border p-2.5">
                      <div>
                        <div className="text-sm font-semibold leading-5 text-slate-900">Full-page screenshots</div>
                        <div className="text-[11px] text-slate-600">
                          Capture the entire page (not just the viewport).
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 accent-indigo-600"
                        checked={advanced.fullPage}
                        onChange={() => setAdvancedField("fullPage", !advanced.fullPage)}
                      />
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
        </fieldset>
      </form>
    </div>
  );
}

