import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Loader from "../components/Loader";
import SectionCard from "../components/SectionCard";
import { getDesignHistory, getDesignRun } from "../services/api";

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

export default function DesignReports() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");

  const [modal, setModal] = useState({ open: false, loading: false, error: "", data: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await getDesignHistory(60);
        if (!alive) return;
        setItems(res.items || []);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || "Failed to load Design Validation history");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return (items || [])
      .filter((r) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        const hay = `${r.name || ""} ${r.websiteUrl || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .filter((r) => (sourceFilter === "all" ? true : r.sourceType === sourceFilter));
  }, [items, query, sourceFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={() => navigate(-1)} className="wtp-btn-ghost px-3 py-2 text-sm">
            ← Back
          </button>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Design reports</h2>
          <p className="mt-1 text-sm text-slate-600">Saved Design Validation history (Upload / Figma).</p>
        </div>
        <Link className="wtp-btn-primary w-full sm:w-auto" to="/design-validation">
          Run new validation
        </Link>
      </div>

      <SectionCard
        title="History"
        description="Search and filter your saved validations."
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
          <div>
            <label className="text-xs font-medium text-slate-600">Source</label>
            <select className="wtp-input bg-white" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="upload">Upload</option>
              <option value="figma">Figma</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}
      </SectionCard>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.length ? (
          filtered.map((r) => (
            <div key={r.id} className="wtp-card overflow-hidden p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                    {r.sourceType === "figma" ? "Figma" : "Upload"}
                  </div>
                  <div className="mt-2 truncate text-sm font-semibold text-slate-900">{r.name || hostOf(r.websiteUrl)}</div>
                  <div className="mt-1 truncate text-xs text-slate-600">{r.websiteUrl}</div>
                  <div className="mt-1 text-xs text-slate-500">{formatWhen(r.createdAt)}</div>
                </div>
                <div className="shrink-0 self-start rounded-xl bg-slate-50 px-3 py-2 text-center ring-1 ring-inset ring-slate-200">
                  <div className="text-xs font-semibold text-slate-500">Match</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {typeof r.matchPercent === "number" ? `${r.matchPercent.toFixed(1)}%` : "-"}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  className="wtp-btn-primary w-full px-3 py-2 sm:w-auto"
                  onClick={async () => {
                    setModal({ open: true, loading: true, error: "", data: null });
                    try {
                      const full = await getDesignRun(r.id);
                      setModal({ open: true, loading: false, error: "", data: full });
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
                <Link className="wtp-btn-ghost w-full px-3 py-2 sm:w-auto" to="/design-validation">
                  Open tool
                </Link>
              </div>
            </div>
          ))
        ) : (
          <div className="wtp-card-soft p-6 text-sm text-slate-600">
            <div className="text-base font-semibold text-slate-900">No reports found</div>
            <div className="mt-1">Run Design Validation to generate and save reports.</div>
          </div>
        )}
      </div>

      {modal.open
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close report modal"
                onClick={() => setModal({ open: false, loading: false, error: "", data: null })}
              />
              <div className="relative z-10 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Design Validation report</div>
                    <div className="mt-1 truncate text-lg font-semibold text-slate-900">{modal.data?.name || hostOf(modal.data?.websiteUrl)}</div>
                    <div className="mt-1 truncate text-xs text-slate-600">{modal.data?.websiteUrl || ""}</div>
                  </div>
                  <button
                    type="button"
                    className="wtp-btn-ghost px-3 py-2"
                    onClick={() => setModal({ open: false, loading: false, error: "", data: null })}
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4">
                  {modal.loading ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                      <Loader />
                      Loading report...
                    </div>
                  ) : modal.error ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{modal.error}</div>
                  ) : modal.data ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="wtp-kpi">
                        <div className="text-xs font-semibold text-slate-500">Source</div>
                        <div className="mt-1 text-lg font-semibold text-slate-900">{modal.data.sourceType}</div>
                      </div>
                      <div className="wtp-kpi">
                        <div className="text-xs font-semibold text-slate-500">Avg match</div>
                        <div className="mt-1 text-lg font-semibold text-slate-900">
                          {typeof modal.data.summary?.matchPercent === "number" ? `${modal.data.summary.matchPercent.toFixed(2)}%` : "-"}
                        </div>
                      </div>
                      <div className="wtp-kpi">
                        <div className="text-xs font-semibold text-slate-500">Created</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">{formatWhen(modal.data.createdAt)}</div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
