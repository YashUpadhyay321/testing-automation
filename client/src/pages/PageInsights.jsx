import { Link } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import SectionCard from "../components/SectionCard";
import { runAuditSuite } from "../services/api";

function normalizeLikeUrl(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function safeHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function pathDepth(url) {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return parts.length;
  } catch {
    return 0;
  }
}

const testingModes = [
  { key: "performance", label: "Performance" },
  { key: "seo", label: "SEO" },
  { key: "accessibility", label: "Accessibility" },
];

const progressSteps = [
  { title: "Preparing analysis", detail: "Normalizing the URL and setting up checks." },
  { title: "Running checks", detail: "Collecting performance, SEO, and accessibility signals." },
  { title: "Building the report", detail: "Grouping findings and calculating summary scores." },
  { title: "Opening results", detail: "Sending you to the saved report." },
];

export default function PageInsights() {
  const progressTimerRef = useRef(null);
  const [url, setUrl] = useState("");
  const [modes, setModes] = useState({
    performance: true,
    seo: true,
    accessibility: true,
  });
  const [notes, setNotes] = useState("");
  const [startError, setStartError] = useState("");
  const [progressIndex, setProgressIndex] = useState(0);
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressHidden, setProgressHidden] = useState(false);
  const [activeRuns, setActiveRuns] = useState([]);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, []);

  const normalizedUrl = useMemo(() => normalizeLikeUrl(url), [url]);
  const host = useMemo(() => safeHost(normalizedUrl), [normalizedUrl]);
  const depth = useMemo(() => pathDepth(normalizedUrl), [normalizedUrl]);
  const selectedCount = Object.values(modes).filter(Boolean).length;
  const isValid = Boolean(host);

  function updateRun(clientId, patch) {
    setActiveRuns((prev) => prev.map((run) => (run.clientId === clientId ? { ...run, ...patch } : run)));
  }

  async function handleStartTest() {
    if (!isValid) return;

    const selectedModes = Object.fromEntries(
      Object.entries(modes).filter(([, active]) => active)
    );

    if (!Object.keys(selectedModes).length) {
      setStartError("Pick at least one check to run.");
      return;
    }

    setStartError("");
    setProgressIndex(0);
    setProgressOpen(true);
    setProgressHidden(false);

    if (!progressTimerRef.current) {
      progressTimerRef.current = setInterval(() => {
        setProgressIndex((current) => {
          if (current >= progressSteps.length - 2) {
            return progressSteps.length - 2;
          }
          return current + 1;
        });
      }, 1100);
    }

    const draft = {
      url: normalizedUrl,
      modes,
      notes,
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem("wtp_page_insights_draft", JSON.stringify(draft));

    const clientId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `run-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const startedAt = new Date().toISOString();

    setActiveRuns((prev) => [
      {
        clientId,
        label: `${host || "site"} · ${new Date(startedAt).toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })}`,
        status: "starting",
        suiteId: "",
        error: "",
        startedAt,
      },
      ...prev,
    ]);

    try {
      const suite = await runAuditSuite({
        name: `Page Insights - ${host || "run"}`,
        url: normalizedUrl,
        include: selectedModes,
      });
      updateRun(clientId, {
        status: "completed",
        suiteId: suite?.id || "",
        error: "",
        finishedAt: new Date().toISOString(),
      });
      setProgressIndex(progressSteps.length - 1);
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to start Page Insights test";
      updateRun(clientId, {
        status: "failed",
        error: message,
        finishedAt: new Date().toISOString(),
      });
      setStartError(message);
    }
  }

  const localPreview = useMemo(() => {
    const items = [];
    if (!isValid) {
      items.push({
        title: "Paste a valid URL",
        detail: "We need a full website URL before we can show a test preview.",
        tone: "rose",
      });
      return items;
    }

    items.push({
      title: "Target host",
      detail: host,
      tone: "indigo",
    });

    items.push({
      title: "Route depth",
      detail: depth === 0 ? "Homepage" : `${depth} nested segment${depth === 1 ? "" : "s"}`,
      tone: "sky",
    });

    items.push({
      title: "Selected checks",
      detail: `${selectedCount} mode${selectedCount === 1 ? "" : "s"} selected`,
      tone: "emerald",
    });

    return items;
  }, [depth, host, isValid, selectedCount]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 pb-10">
      <SectionCard>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-[0.24em] text-indigo-600">
              Page Insights
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              Analyze a page
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Enter a URL, choose the checks you want to focus on, and run a real analysis with a
              clear progress view while the report is built.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!isValid}
              onClick={handleStartTest}
            >
              {activeRuns.length > 0 ? `Analyzing... (${activeRuns.length})` : "Analyze page"}
            </button>
            <Link
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              to="/page-insights-reports"
            >
              Open reports
            </Link>
          </div>
        </div>
        {startError ? (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {startError}
          </div>
        ) : null}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <SectionCard title="Analysis setup" description="Tune the URL and checks before running the report.">
          <div className="space-y-5">
            <div>
              <label className="text-sm font-semibold text-slate-900">Website URL</label>
              <input
                className="wtp-input mt-2"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="example.com"
              />
              <p className="mt-2 text-xs text-slate-500">We’ll normalize the URL before the analysis starts.</p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-semibold text-slate-900">Focus areas</label>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {selectedCount} selected
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {testingModes.map((mode) => {
                  const active = modes[mode.key];
                  return (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => setModes((prev) => ({ ...prev, [mode.key]: !prev[mode.key] }))}
                      className={[
                        "rounded-2xl border px-4 py-3 text-left shadow-sm transition",
                        active
                          ? "border-violet-200 bg-violet-50 text-violet-700"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <div className="text-sm font-semibold">{mode.label}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        {active ? "Included in this analysis" : "Not included"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-900">Notes</label>
              <textarea
                className="wtp-input mt-2 min-h-28 resize-y"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Use this area for quick test notes, known issues, or what you want to check first."
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Quick preview" description="A quick read on the URL before the analysis runs.">
          <div className="space-y-3">
            {localPreview.map((item) => {
              const tone =
                item.tone === "rose"
                  ? "from-rose-50 to-white border-rose-200"
                  : item.tone === "emerald"
                    ? "from-emerald-50 to-white border-emerald-200"
                    : item.tone === "sky"
                      ? "from-sky-50 to-white border-sky-200"
                      : "from-indigo-50 to-white border-indigo-200";
              return (
                <div key={item.title} className={`rounded-2xl border bg-gradient-to-br p-4 shadow-sm ${tone}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{item.title}</div>
                  <div className="mt-2 break-words text-sm font-semibold text-slate-900">{item.detail}</div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold text-slate-900">Suggested next step</div>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              When you're ready, open the reports page to view saved results, comparisons, and history.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                to="/page-insights-reports"
              >
                View reports
              </Link>
            </div>
          </div>
        </SectionCard>
      </div>

      {progressOpen
        ? createPortal(
            <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
              <div className="w-full max-w-2xl rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_28px_90px_rgba(15,23,42,0.24)]">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-200">
                      <span className="text-2xl">◔</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-indigo-700 ring-1 ring-inset ring-indigo-200">
                        Running analysis
                      </div>
                      <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                        We're working on your report
                      </h2>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        Collecting results, grouping issues, and preparing the report page.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                    onClick={() => {
                      setProgressOpen(false);
                      setProgressHidden(true);
                    }}
                  >
                    Hide
                  </button>
                </div>

                <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-sky-500 to-violet-600 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, ((progressIndex + 1) / progressSteps.length) * 100)}%`,
                    }}
                  />
                </div>

                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Active runs</div>
                      <div className="text-xs text-slate-600">
                        Each click creates a separate run. Finished runs get their own report link.
                      </div>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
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
                        <div key={run.clientId} className={`rounded-2xl border p-3 ${tone}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900">
                                Run {activeRuns.length - index}: {run.label}
                              </div>
                              <div className="mt-1 text-xs text-slate-600">
                                {run.status === "starting"
                                  ? "Starting analysis"
                                  : run.status === "completed"
                                    ? "Finished successfully"
                                    : run.status === "failed"
                                      ? run.error
                                      : "Running analysis"}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-2">
                              <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                {run.status}
                              </span>
                              {run.status === "completed" && run.suiteId ? (
                                <Link
                                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                                  to={`/page-insights-reports?open=${encodeURIComponent(run.suiteId)}`}
                                >
                                  Open report
                                </Link>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 grid gap-3">
                  {progressSteps.map((step, index) => {
                    const active = index === progressIndex;
                    const done = index < progressIndex;
                    return (
                      <div
                        key={step.title}
                        className={[
                          "flex items-start gap-3 rounded-2xl border p-4 transition",
                          active
                            ? "border-indigo-200 bg-indigo-50 shadow-sm"
                            : done
                              ? "border-emerald-200 bg-emerald-50/70"
                              : "border-slate-200 bg-white",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                            active
                              ? "bg-indigo-600 text-white"
                              : done
                                ? "bg-emerald-500 text-white"
                                : "bg-slate-100 text-slate-500",
                          ].join(" ")}
                        >
                          {done ? "✓" : index + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900">{step.title}</div>
                          <div className="mt-1 text-sm leading-6 text-slate-600">{step.detail}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {activeRuns.length > 0 && progressHidden
        ? createPortal(
            <div className="fixed bottom-5 right-5 z-[240]">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-500"
                onClick={() => {
                  setProgressHidden(false);
                  setProgressOpen(true);
                }}
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-white/90" />
                Show progress
              </button>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
