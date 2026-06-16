import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Loader from "../components/Loader";
import SectionCard from "../components/SectionCard";
import Tabs from "../components/Tabs";
import { deleteAuditSuite, getAuditSuite, getAuditSuiteHistory } from "../services/api";

function scorePct(score01) {
  if (typeof score01 !== "number" || Number.isNaN(score01)) return "-";
  return Math.round(score01 * 100);
}

function formatWhen(iso) {
  if (!iso) return "-";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "-";
  return new Date(t).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url || "-";
  }
}

function levelBadge(level) {
  const l = String(level || "").toLowerCase();
  if (l === "error" || l === "critical") return "wtp-badge-danger";
  if (l === "warning") return "wtp-badge-warning";
  if (l === "info") return "wtp-badge-muted";
  return "wtp-badge-muted";
}

function formatMetricValue(key, value) {
  if (value == null || value === "" || Number.isNaN(value)) return "-";
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "-";

  if (key === "CLS") return num.toFixed(3);
  if (String(key).endsWith("_s")) return num.toFixed(3);
  if (String(key).endsWith("_ms")) return Math.round(num).toString();

  if (Math.abs(num) >= 1000) return Math.round(num).toLocaleString();
  if (Number.isInteger(num)) return num.toString();
  return num.toFixed(2);
}

function scoreTone(score01) {
  const score = typeof score01 === "number" ? Math.round(score01 * 100) : null;
  if (score == null) {
    return {
      panel: "from-slate-50 to-white border-slate-200",
      value: "text-slate-900",
      accent: "bg-slate-400",
    };
  }
  if (score >= 90) {
    return {
      panel: "from-emerald-50 to-white border-emerald-200",
      value: "text-emerald-700",
      accent: "bg-emerald-500",
    };
  }
  if (score >= 50) {
    return {
      panel: "from-amber-50 to-white border-amber-200",
      value: "text-amber-700",
      accent: "bg-amber-500",
    };
  }
  return {
    panel: "from-rose-50 to-white border-rose-200",
    value: "text-rose-700",
    accent: "bg-rose-500",
  };
}

export default function PageInsightsReports() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("performance"); // modal tab
  const [deletingId, setDeletingId] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);

  const [modal, setModal] = useState({ open: false, loading: false, error: "", data: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await getAuditSuiteHistory(60);
        if (!alive) return;
        setItems(res.items || []);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || "Failed to load Page Insights reports");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId) return undefined;

    let alive = true;
    (async () => {
      try {
        setModal({ open: true, loading: true, error: "", data: null });
        const full = await getAuditSuite(openId);
        if (!alive) return;
        setModal({ open: true, loading: false, error: "", data: full });
        setTab("performance");
      } catch (e) {
        if (!alive) return;
        setModal({
          open: true,
          loading: false,
          error: e?.response?.data?.message || "Failed to load report",
          data: null,
        });
      }
    })();

    return () => {
      alive = false;
    };
  }, [searchParams]);

  useEffect(() => {
    if (!modal.open) return undefined;

    const { body, documentElement } = document;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverflow = documentElement.style.overflow;

    body.style.overflow = "hidden";
    documentElement.style.overflow = "hidden";

    return () => {
      body.style.overflow = prevBodyOverflow;
      documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [modal.open]);

  const filtered = useMemo(() => {
    return (items || [])
      .filter((r) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        const hay = `${r.name || ""} ${r.url || ""}`.toLowerCase();
        return hay.includes(q);
      });
  }, [items, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={() => navigate(-1)} className="wtp-btn-ghost px-3 py-2 text-sm">
            ← Back
          </button>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Page Insights reports</h2>
          <p className="mt-1 text-sm text-slate-600">Saved full reports (Performance + SEO + Accessibility).</p>
        </div>
        <Link className="wtp-btn-primary w-full sm:w-auto" to="/page-insights">
          Run new audit
        </Link>
      </div>

      <SectionCard
        title="History"
        description="Search and filter your saved reports."
        right={
          loading ? (
            <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
              <Loader />
              Loading...
            </div>
          ) : null
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-slate-600">Search</label>
            <input
              className="wtp-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or URL..."
            />
          </div>
          <div className="text-xs text-slate-500 md:pt-6">Tip: Use "Run Full Analysis" to save one report.</div>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}
      </SectionCard>

      {pendingDelete
        ? createPortal(
            <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close delete modal"
                onClick={() => setPendingDelete(null)}
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <h3 className="text-lg font-semibold text-slate-900">Delete Report</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Delete <span className="font-semibold">{pendingDelete.label}</span>? This cannot be undone.
                </p>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="wtp-btn-ghost px-3 py-1.5"
                    onClick={() => setPendingDelete(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="wtp-btn-primary px-3 py-1.5"
                    onClick={async () => {
                      const { id } = pendingDelete;
                      try {
                        setDeletingId(id);
                        await deleteAuditSuite(id);
                        setItems((prev) => prev.filter((item) => item.id !== id));
                        if (modal.open && modal.data?.id === id) {
                          setModal({ open: false, loading: false, error: "", data: null });
                        }
                        setPendingDelete(null);
                      } catch (e) {
                        setError(e?.response?.data?.message || "Failed to delete report");
                      } finally {
                        setDeletingId("");
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.length ? (
          filtered.map((r) => (
            <div key={r.id} className="wtp-card overflow-hidden p-4 sm:p-5">
              <div className="relative overflow-hidden rounded-2xl border border-indigo-100/80 bg-gradient-to-br from-white via-white to-indigo-50/50 p-4 shadow-[0_10px_30px_rgba(99,102,241,0.06)] sm:p-5">
                <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-indigo-100/70 blur-3xl" />
                <div className="pointer-events-none absolute -left-10 bottom-0 h-20 w-20 rounded-full bg-sky-100/60 blur-3xl" />

                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                      Full report
                    </div>
                    <div className="mt-3 truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                      {r.name || hostOf(r.url)}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-600">{r.url}</div>
                    <div className="mt-1 text-xs text-slate-500">{formatWhen(r.createdAt)}</div>
                  </div>

                  <div
                    className={[
                      "shrink-0 self-start rounded-2xl border px-4 py-3 text-center shadow-sm",
                      scoreTone(r.summary?.averageScore).panel,
                    ].join(" ")}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Avg</div>
                    <div className={["mt-1 text-3xl font-semibold leading-none", scoreTone(r.summary?.averageScore).value].join(" ")}>
                      {typeof r.summary?.averageScore === "number" ? scorePct(r.summary.averageScore) : "-"}
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${scoreTone(r.summary?.averageScore).accent}`} />
                      <span className="text-[11px] font-medium text-slate-500">overall score</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  {[
                    { label: "Perf", value: r.summary?.scores?.performance },
                    { label: "SEO", value: r.summary?.scores?.seo },
                    { label: "A11y", value: r.summary?.scores?.accessibility },
                  ].map((metric) => {
                    const tone = scoreTone(metric.value);
                    const pct = typeof metric.value === "number" ? scorePct(metric.value) : null;
                    return (
                      <div
                        key={metric.label}
                        className={[
                          "rounded-2xl border p-3 shadow-sm transition",
                          tone.panel,
                        ].join(" ")}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{metric.label}</div>
                          <span className={`h-2.5 w-2.5 rounded-full ${tone.accent}`} />
                        </div>
                        <div className={["mt-2 text-2xl font-semibold leading-none", tone.value].join(" ")}>
                          {pct ?? "-"}
                        </div>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/70 ring-1 ring-inset ring-slate-200/60">
                          <div
                            className={`h-full rounded-full ${tone.accent}`}
                            style={{ width: pct == null ? "0%" : `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  className="wtp-btn-primary w-full px-3 py-2 sm:w-auto"
                  onClick={async () => {
                    setModal({ open: true, loading: true, error: "", data: null });
                    try {
                      const full = await getAuditSuite(r.id);
                      setModal({ open: true, loading: false, error: "", data: full });
                      setTab("performance");
                    } catch (e) {
                      setModal({
                        open: true,
                        loading: false,
                        error: e?.response?.data?.message || "Failed to load report",
                        data: null,
                      });
                    }
                  }}
                >
                  View report
                </button>
                <button
                  type="button"
                  className="w-full rounded-xl border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  disabled={deletingId === r.id}
                  onClick={async () => {
                    const label = r.name || hostOf(r.url);
                    setPendingDelete({ id: r.id, label });
                  }}
                >
                  {deletingId === r.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="wtp-card-soft p-6 text-sm text-slate-600">
            <div className="text-base font-semibold text-slate-900">No full reports found</div>
            <div className="mt-1">Use Page Insights &gt; Run Full Analysis to save one combined report.</div>
          </div>
        )}
      </div>

      {modal.open
        ? createPortal(
            <div className="fixed inset-0 z-[220] overflow-hidden p-4 overscroll-contain sm:p-6">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close report modal"
                onClick={() => setModal({ open: false, loading: false, error: "", data: null })}
              />
              <div className="relative z-10 mx-auto flex h-full w-full items-center justify-center">
                <div className="relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-[32px] border border-slate-200/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.98))] shadow-[0_24px_80px_rgba(15,23,42,0.22)]">
                  <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-5 sm:px-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                          Page Insights Report
                        </div>
                        <div className="mt-2 break-words text-3xl font-semibold text-slate-900">
                          {modal.data?.name || hostOf(modal.data?.url)}
                        </div>
                        <div className="mt-2 break-all text-sm text-slate-600">{modal.data?.url || ""}</div>
                        <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                          <span className="h-2 w-2 rounded-full bg-indigo-500" />
                          Combined audit snapshot
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Close report"
                        className="shrink-0 rounded-full p-2 text-rose-500 transition hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => setModal({ open: false, loading: false, error: "", data: null })}
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 20 20"
                          fill="none"
                          className="h-6 w-6"
                        >
                          <path
                            d="M5 5L15 15M15 5L5 15"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-5 py-3 backdrop-blur sm:px-6">
                    <Tabs
                      tabs={[
                        { key: "performance", label: "Performance" },
                        { key: "seo", label: "SEO" },
                        { key: "accessibility", label: "Accessibility" },
                      ]}
                      activeKey={tab}
                      onChange={setTab}
                    />
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                    {modal.loading ? (
                      <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                        <Loader />
                        Loading report...
                      </div>
                    ) : modal.error ? (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{modal.error}</div>
                    ) : modal.data ? (
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                          <div
                            className={`rounded-3xl border bg-gradient-to-b p-5 shadow-sm ${
                              scoreTone(modal.data.summary?.scores?.performance).panel
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Performance</div>
                              <span className={`h-2.5 w-2.5 rounded-full ${scoreTone(modal.data.summary?.scores?.performance).accent}`} />
                            </div>
                            <div className={`mt-3 text-4xl font-semibold ${scoreTone(modal.data.summary?.scores?.performance).value}`}>
                              {typeof modal.data.summary?.scores?.performance === "number" ? scorePct(modal.data.summary.scores.performance) : "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">Lighthouse speed and responsiveness</div>
                          </div>
                          <div
                            className={`rounded-3xl border bg-gradient-to-b p-5 shadow-sm ${
                              scoreTone(modal.data.summary?.scores?.seo).panel
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">SEO</div>
                              <span className={`h-2.5 w-2.5 rounded-full ${scoreTone(modal.data.summary?.scores?.seo).accent}`} />
                            </div>
                            <div className={`mt-3 text-4xl font-semibold ${scoreTone(modal.data.summary?.scores?.seo).value}`}>
                              {typeof modal.data.summary?.scores?.seo === "number" ? scorePct(modal.data.summary.scores.seo) : "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">Metadata, crawlability, and structure</div>
                          </div>
                          <div
                            className={`rounded-3xl border bg-gradient-to-b p-5 shadow-sm ${
                              scoreTone(modal.data.summary?.scores?.accessibility).panel
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Accessibility</div>
                              <span className={`h-2.5 w-2.5 rounded-full ${scoreTone(modal.data.summary?.scores?.accessibility).accent}`} />
                            </div>
                            <div className={`mt-3 text-4xl font-semibold ${scoreTone(modal.data.summary?.scores?.accessibility).value}`}>
                              {typeof modal.data.summary?.scores?.accessibility === "number" ? scorePct(modal.data.summary.scores.accessibility) : "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">WCAG and semantic quality signals</div>
                          </div>
                          <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm">
                            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Created</div>
                            <div className="mt-3 text-xl font-semibold text-slate-900">{formatWhen(modal.data.createdAt)}</div>
                            <div className="mt-1 text-xs text-slate-500">Saved report timestamp</div>
                          </div>
                        </div>

                        {tab === "performance" ? (
                          modal.data.audits?.performance ? (
                            <div className="grid gap-3 xl:grid-cols-2">
                              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Core metrics</div>
                                <div className="mt-2 grid gap-2 text-sm">
                                  {Object.entries(modal.data.audits.performance.summary?.metrics || {}).map(([k, v]) => (
                                    <div key={k} className="flex items-center justify-between gap-3">
                                      <div className="font-medium text-slate-700">{k}</div>
                                      <div className="font-semibold text-slate-900">{formatMetricValue(k, v)}</div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Opportunities</div>
                                <div className="mt-2 grid gap-2 text-sm">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="font-medium text-slate-700">Render blocking</div>
                                    <div className="font-semibold text-slate-900">
                                      {modal.data.audits.performance.summary?.opportunities?.renderBlockingCount ?? 0}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="font-medium text-slate-700">Unused CSS</div>
                                    <div className="font-semibold text-slate-900">
                                      {modal.data.audits.performance.summary?.opportunities?.unusedCssCount ?? 0}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="font-medium text-slate-700">Unused JS</div>
                                    <div className="font-semibold text-slate-900">
                                      {modal.data.audits.performance.summary?.opportunities?.unusedJsCount ?? 0}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="font-medium text-slate-700">Slow resources</div>
                                    <div className="font-semibold text-slate-900">
                                      {modal.data.audits.performance.summary?.slowResourcesCount ?? 0}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                              No performance audit in this report.
                            </div>
                          )
                        ) : null}

                        {tab === "seo" ? (
                          modal.data.audits?.seo ? (
                            <div className="space-y-3">
                              <div className="grid gap-3 sm:grid-cols-3">
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Errors</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.seo.summary?.counts?.error ?? 0}
                                  </div>
                                </div>
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Warnings</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.seo.summary?.counts?.warning ?? 0}
                                  </div>
                                </div>
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Info</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.seo.summary?.counts?.info ?? 0}
                                  </div>
                                </div>
                              </div>
                              <ul className="space-y-2">
                                {(modal.data.audits.seo.raw?.checks || []).slice(0, 30).map((c) => (
                                  <li key={c.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="min-w-0 flex-1">
                                        <div className="break-words text-sm font-semibold text-slate-900">{c.title}</div>
                                        <div className="mt-1 break-words text-sm leading-6 text-slate-600">{c.detail}</div>
                                      </div>
                                      <span className={`self-start ${levelBadge(c.level)}`}>{c.level}</span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                              No SEO audit in this report.
                            </div>
                          )
                        ) : null}

                        {tab === "accessibility" ? (
                          modal.data.audits?.accessibility ? (
                            <div className="space-y-3">
                              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Violations</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.accessibility.summary?.counts?.violations ??
                                      (modal.data.audits.accessibility.raw?.violations?.length || 0)}
                                  </div>
                                </div>
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Critical</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.accessibility.summary?.counts?.critical ?? 0}
                                  </div>
                                </div>
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Warnings</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.accessibility.summary?.counts?.warning ?? 0}
                                  </div>
                                </div>
                                <div className="wtp-kpi">
                                  <div className="text-xs font-semibold text-slate-500">Info</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                                    {modal.data.audits.accessibility.summary?.counts?.info ?? 0}
                                  </div>
                                </div>
                              </div>
                              <ul className="space-y-2">
                                {(modal.data.audits.accessibility.raw?.violations || []).slice(0, 25).map((v) => (
                                  <li key={v.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="min-w-0 flex-1">
                                        <div className="break-words text-sm font-semibold text-slate-900">{v.help || v.ruleId}</div>
                                        <div className="mt-1 break-words text-sm leading-6 text-slate-600">{v.description}</div>
                                      </div>
                                      <span className={`self-start ${levelBadge(v.severity)}`}>{v.severity}</span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                              No accessibility audit in this report.
                            </div>
                          )
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
