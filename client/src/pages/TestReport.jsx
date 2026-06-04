import TestCard from "../components/TestCard";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Loader from "../components/Loader";
import { deleteTestRun, getHistory } from "../services/api";
import SectionCard from "../components/SectionCard";

export default function TestReport() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deletingIds, setDeletingIds] = useState({});
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const history = await getHistory(30);
        if (!alive) return;
        setRuns(history.items || []);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || "Failed to load history");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const filtered = runs
    .filter((r) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      const hay = `${r.name || ""} ${r.url || ""}`.toLowerCase();
      return hay.includes(q);
    })
    .filter((r) => (statusFilter === "all" ? true : r.status === statusFilter));

  return (
    <div className="space-y-6">
      <SectionCard
        title="History"
        description="Search and filter your recent runs."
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
            <label className="text-xs font-medium text-slate-600">Status</label>
            <select
              className="wtp-input bg-white"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="running">Running</option>
              <option value="queued">Queued</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}
      </SectionCard>

      {pendingDelete
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close delete modal"
                onClick={() => setPendingDelete(null)}
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <h3 className="text-lg font-semibold text-slate-900">Delete Test</h3>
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
                        setDeletingIds((prev) => ({ ...prev, [id]: true }));
                        await deleteTestRun(id);
                        setRuns((prev) => prev.filter((item) => item.id !== id));
                        setPendingDelete(null);
                      } catch (e) {
                        const msg = e?.response?.data?.message || e?.message || "Failed to delete test";
                        setError(msg);
                      } finally {
                        setDeletingIds((prev) => {
                          const next = { ...prev };
                          delete next[id];
                          return next;
                        });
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
          filtered.map((t) => (
            <TestCard
              key={t.id}
              test={{
                ...t,
                deleting: Boolean(deletingIds[t.id]),
                onDelete: async (id, label) => {
                  setPendingDelete({ id, label });
                },
              }}
            />
          ))
        ) : (
          <div className="wtp-card-soft p-6 text-sm text-slate-600">
            <div className="text-base font-semibold text-slate-900">No runs found</div>
            <div className="mt-1">Try clearing filters, or run a new test.</div>
          </div>
        )}
      </div>
    </div>
  );
}
