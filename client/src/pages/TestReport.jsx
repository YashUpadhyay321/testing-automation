import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Loader from "../components/Loader";
import SectionCard from "../components/SectionCard";
import TestCard from "../components/TestCard";
import { deleteTestRun, getHistory, getTestRun } from "../services/api";
import { getTestHistory } from "../utils/testHistory";

const ARCHIVE_KEY = "wtp_test_report_archived_v1";
const FOLDER_KEY = "wtp_test_report_folders_v1";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore local storage failures
  }
}

function normalizeFolderName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function readFolderMap() {
  const raw = readJson(FOLDER_KEY, {});
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

function writeFolderMap(value) {
  writeJson(FOLDER_KEY, value);
}

function hostOf(url) {
  try {
    return new URL(url).hostname || "Unknown";
  } catch {
    return "Unknown";
  }
}

function folderOf(url) {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    return segments[0] || "(root)";
  } catch {
    return "(root)";
  }
}

function durationMs(run) {
  const start = new Date(run?.createdAt).getTime();
  const end = new Date(run?.finishedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return run?.durationMs ?? null;
  return Math.max(0, end - start);
}

function formatDuration(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return "-";
  const total = Math.round(Number(ms));
  if (total < 1000) return `${total}ms`;
  const seconds = Math.floor(total / 1000);
  const mins = Math.floor(seconds / 60);
  const remain = seconds % 60;
  if (!mins) return `${seconds}s`;
  return `${mins}m ${String(remain).padStart(2, "0")}s`;
}

function formatWhen(value) {
  if (!value) return "-";
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "-";
  return new Date(time).toLocaleString();
}

function matchDateFilter(run, dateFilter, from, to) {
  const created = new Date(run?.createdAt).getTime();
  if (!Number.isFinite(created)) return false;
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  if (dateFilter === "today") {
    const today = new Date().setHours(0, 0, 0, 0);
    return created >= today;
  }
  if (dateFilter === "7d") return created >= now - 7 * day;
  if (dateFilter === "30d") return created >= now - 30 * day;
  if (dateFilter === "custom") {
    if (from) {
      const start = new Date(from).setHours(0, 0, 0, 0);
      if (Number.isFinite(start) && created < start) return false;
    }
    if (to) {
      const end = new Date(to).setHours(23, 59, 59, 999);
      if (Number.isFinite(end) && created > end) return false;
    }
  }
  return true;
}

function getErrorCount(run) {
  return Number(run?.consoleErrorCount || 0) + Number(run?.networkIssueCount || 0);
}

function compareScore(prev, current) {
  if (typeof prev !== "number" || typeof current !== "number") return null;
  const delta = Math.round((current - prev) * 100);
  return delta;
}

function compareLabel(delta) {
  if (delta == null) return "—";
  if (delta === 0) return "No change";
  return `${delta > 0 ? "+" : ""}${delta}`;
}

export default function TestReport() {
  const navigate = useNavigate();
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [groupBy, setGroupBy] = useState("status");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deletingIds, setDeletingIds] = useState({});
  const [archivingIds, setArchivingIds] = useState({});
  const [pendingDelete, setPendingDelete] = useState(null);
  const [archivedIds, setArchivedIds] = useState(() => new Set(readJson(ARCHIVE_KEY, [])));
  const [folderMap, setFolderMap] = useState(() => readFolderMap());
  const [folderModal, setFolderModal] = useState({ open: false, folderName: "", creating: false, error: "" });
  const [expandedFolders, setExpandedFolders] = useState(() => new Set());
  const [activeFolderKey, setActiveFolderKey] = useState("");
  const [compareModal, setCompareModal] = useState({ open: false, loading: false, error: "", left: null, right: null });

  useEffect(() => {
    writeJson(ARCHIVE_KEY, Array.from(archivedIds));
  }, [archivedIds]);

  useEffect(() => {
    writeFolderMap(folderMap);
  }, [folderMap]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const history = await getHistory(60);
        if (!alive) return;
        setRuns(history.items || []);
      } catch (e) {
        if (!alive) return;
        const localRuns = getTestHistory().slice(0, 60);
        if (localRuns.length) {
          setRuns(localRuns);
          setError("Showing local history because the server history could not be loaded.");
        } else {
          setError(e?.response?.data?.message || "Failed to load history");
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const summary = useMemo(
    () => ({
      total: runs.length,
      completed: runs.filter((r) => r.status === "completed").length,
      failed: runs.filter((r) => r.status === "failed").length,
      running: runs.filter((r) => r.status === "running").length,
      archived: runs.filter((r) => archivedIds.has(r.id)).length,
    }),
    [runs, archivedIds]
  );

  const visibleRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs
      .filter((r) => matchDateFilter(r, dateFilter, fromDate, toDate))
      .filter((r) => (showArchived ? true : !archivedIds.has(r.id)))
      .filter((r) => {
        if (!q) return true;
        const folder = folderMap[r.id] || folderOf(r.url);
        const hay = `${r.name || ""} ${r.url || ""} ${hostOf(r.url)} ${folder}`.toLowerCase();
        return hay.includes(q);
      })
      .filter((r) => (statusFilter === "all" ? true : r.status === statusFilter));
  }, [runs, query, statusFilter, dateFilter, fromDate, toDate, archivedIds, showArchived, folderMap]);

  const sortedRuns = useMemo(() => {
    const items = [...visibleRuns];
    items.sort((a, b) => {
      if (sortBy === "duration") return (durationMs(b) || 0) - (durationMs(a) || 0);
      if (sortBy === "errors") return getErrorCount(b) - getErrorCount(a);
      if (sortBy === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return items;
  }, [visibleRuns, sortBy]);

  const groupedRuns = useMemo(() => {
    if (groupBy === "none") {
      return [{ key: "all", label: "All runs", items: sortedRuns }];
    }

    const groups = new Map();
    sortedRuns.forEach((run) => {
      const key =
        groupBy === "status"
          ? String(run.status || "unknown")
          : groupBy === "folder"
            ? folderMap[run.id] || folderOf(run.url)
            : hostOf(run.url);
      const label = groupBy === "status" ? key : key;
      if (!groups.has(key)) groups.set(key, { key, label, items: [] });
      groups.get(key).items.push(run);
    });

    return Array.from(groups.values());
  }, [sortedRuns, groupBy, folderMap]);

  const isDrilldownGrouping = groupBy === "folder" || groupBy === "project" || groupBy === "status";
  const showGroupGrid = isDrilldownGrouping && !activeFolderKey;
  const groupTitle =
    groupBy === "project" ? "Project / Host" : groupBy === "folder" ? "Folder" : groupBy === "status" ? "Status" : "Group";
  const groupBackLabel =
    groupBy === "project" ? "Back to hosts" : groupBy === "folder" ? "Back to folders" : "Back to statuses";
  const groupOpenLabel =
    groupBy === "project"
      ? "Click to open this host"
      : groupBy === "folder"
        ? "Click to open this folder"
        : "Click to open this status";
  const groupOpenStateLabel = groupBy === "project" ? "Host" : groupBy === "folder" ? "Folder" : "Status";

  useEffect(() => {
    if (activeFolderKey && !groupedRuns.some((group) => group.key === activeFolderKey)) {
      setActiveFolderKey("");
    }
  }, [activeFolderKey, groupedRuns]);

  const selectedCount = selectedIds.length;

  function toggleSelected(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  function toggleFolderGroup(key) {
    if (!isDrilldownGrouping) return;
    setActiveFolderKey((prev) => (prev === key ? "" : key));
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }

  async function bulkDelete(ids) {
    const confirmLabel = ids.length === 1 ? "Delete selected run" : `Delete ${ids.length} selected runs`;
    setPendingDelete({ id: ids[0], label: confirmLabel, bulkIds: ids });
  }

  async function bulkArchive(ids) {
    setArchivingIds((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
    try {
      setArchivedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return next;
      });
      clearSelection();
    } finally {
      setArchivingIds((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
    }
  }

  async function saveSelectedToFolder(folderName) {
    const nextFolder = normalizeFolderName(folderName);
    if (!nextFolder || !selectedCount) return;

    setFolderMap((prev) => {
      const next = { ...prev };
      selectedIds.forEach((id) => {
        next[id] = nextFolder;
      });
      return next;
    });
    clearSelection();
    setFolderModal({ open: false, folderName: "", creating: false, error: "" });
  }

  async function openCompare(ids) {
    if (ids.length !== 2) return;
    setCompareModal({ open: true, loading: true, error: "", left: null, right: null });
    try {
      const [left, right] = await Promise.all(ids.map((id) => getTestRun(id)));
      setCompareModal({ open: true, loading: false, error: "", left, right });
    } catch (e) {
      setCompareModal({
        open: true,
        loading: false,
        error: e?.response?.data?.message || "Failed to compare runs",
        left: null,
        right: null,
      });
    }
  }

  const compareSummary = useMemo(() => {
    if (!compareModal.left || !compareModal.right) return null;
    const left = compareModal.left;
    const right = compareModal.right;
    const leftDuration = durationMs(left) || 0;
    const rightDuration = durationMs(right) || 0;
    return [
      {
        label: "Screenshots",
        left: left.screenshots?.length || 0,
        right: right.screenshots?.length || 0,
        delta: (right.screenshots?.length || 0) - (left.screenshots?.length || 0),
      },
      {
        label: "Network issues",
        left: left.networkIssues?.length || 0,
        right: right.networkIssues?.length || 0,
        delta: (right.networkIssues?.length || 0) - (left.networkIssues?.length || 0),
      },
      {
        label: "Console errors",
        left: left.consoleErrors?.length || 0,
        right: right.consoleErrors?.length || 0,
        delta: (right.consoleErrors?.length || 0) - (left.consoleErrors?.length || 0),
      },
      {
        label: "Duration",
        left: formatDuration(leftDuration),
        right: formatDuration(rightDuration),
        delta: rightDuration - leftDuration,
      },
    ];
  }, [compareModal.left, compareModal.right]);

  const compareInsight = useMemo(() => {
    if (!compareModal.left || !compareModal.right) return null;
    const left = compareModal.left;
    const right = compareModal.right;
    const leftDuration = durationMs(left) || 0;
    const rightDuration = durationMs(right) || 0;
    const leftNetwork = left.networkIssues?.length || 0;
    const rightNetwork = right.networkIssues?.length || 0;
    const leftConsole = left.consoleErrors?.length || 0;
    const rightConsole = right.consoleErrors?.length || 0;
    const durationWinner = leftDuration === rightDuration ? "same" : leftDuration < rightDuration ? "left" : "right";
    const stabilityWinner =
      leftNetwork + leftConsole === rightNetwork + rightConsole
        ? "same"
        : leftNetwork + leftConsole < rightNetwork + rightConsole
          ? "left"
          : "right";

    const winnerLabel = durationWinner === "same" ? "both runs" : durationWinner === "left" ? "Run A" : "Run B";
    const stableLabel = stabilityWinner === "same" ? "both runs" : stabilityWinner === "left" ? "Run A" : "Run B";
    const durationGap = Math.abs(rightDuration - leftDuration);
    const issueGap = Math.abs(leftNetwork + leftConsole - (rightNetwork + rightConsole));

    if (!durationGap && !issueGap) {
      return {
        tone: "neutral",
        title: "The runs are very similar",
        body: "Screenshots, errors, and duration are closely matched, so this is a good baseline comparison.",
      };
    }

    const durationPart =
      durationGap > 0
        ? `${winnerLabel} was faster by ${formatDuration(durationGap)}.`
        : "Duration stayed the same.";
    const stabilityPart =
      issueGap > 0
        ? `${stableLabel} is cleaner by ${issueGap} issue${issueGap === 1 ? "" : "s"}.`
        : "Issue counts stayed balanced.";

    return {
      tone: durationWinner === "right" && issueGap > 0 ? "positive" : "info",
      title: "Quick summary",
      body: `${durationPart} ${stabilityPart}`,
    };
  }, [compareModal.left, compareModal.right]);

  return (
    <div className="space-y-6 pb-8">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-indigo-50/60 p-5 shadow-sm">
        <div className="pointer-events-none absolute -right-14 -top-10 h-28 w-28 rounded-full bg-indigo-100/50 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-12 h-24 w-24 rounded-full bg-sky-100/40 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex flex-col items-start gap-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              ← Back
            </button>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-700 ring-1 ring-inset ring-indigo-100">
              Test report
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              Review history
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Browse, compare, and manage your recent runs
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Search across saved runs, group them by project, archive what you do not need, and compare two runs side by side.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Total</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{summary.total}</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-700">Done</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-900">{summary.completed}</div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rose-700">Failed</div>
              <div className="mt-1 text-2xl font-semibold text-rose-900">{summary.failed}</div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-700">Running</div>
              <div className="mt-1 text-2xl font-semibold text-amber-900">{summary.running}</div>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-700">Archived</div>
              <div className="mt-1 text-2xl font-semibold text-indigo-900">{summary.archived}</div>
            </div>
          </div>
        </div>
      </section>

      <SectionCard
        title="History"
        description="Search, filter, group, archive, and compare your recent runs."
        right={
          loading ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 shadow-sm">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500 animate-pulse" />
              Loading history...
            </div>
          ) : null
        }
      >
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-slate-600">Search</label>
            <input
              className="wtp-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, URL, project, or folder..."
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Status</label>
            <select className="wtp-input bg-white" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="running">Running</option>
              <option value="queued">Queued</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Sort by</label>
            <select className="wtp-input bg-white" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="duration">Duration</option>
              <option value="errors">Errors</option>
            </select>
          </div>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <div>
            <label className="text-xs font-medium text-slate-600">Date filter</label>
            <select className="wtp-input bg-white" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
              <option value="all">All time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">From</label>
            <input
              type="date"
              className="wtp-input bg-white"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              disabled={dateFilter !== "custom"}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">To</label>
            <input
              type="date"
              className="wtp-input bg-white"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              disabled={dateFilter !== "custom"}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Group by</label>
            <select className="wtp-input bg-white" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
              <option value="project">Project / Host</option>
              <option value="folder">Folder</option>
              <option value="status">Status</option>
              <option value="none">No grouping</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived runs
          </label>
          <div className="text-sm text-slate-500">
            {visibleRuns.length} visible of {runs.length} total
          </div>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}

        {selectedCount ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3">
            <div className="text-sm font-medium text-indigo-900">
              {selectedCount} selected
              {selectedCount === 2 ? <span className="ml-2 text-indigo-700">Ready to compare</span> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="wtp-btn-ghost px-3 py-2"
                onClick={() => setFolderModal({ open: true, folderName: "", creating: false, error: "" })}
                disabled={!selectedCount}
              >
                Add to folder
              </button>
              <button
                type="button"
                className="wtp-btn-ghost px-3 py-2"
                onClick={() => bulkArchive(selectedIds)}
                disabled={!selectedCount}
              >
                Archive selected
              </button>
              <button
                type="button"
                className="wtp-btn-ghost px-3 py-2 text-rose-700"
                onClick={() => bulkDelete(selectedIds)}
                disabled={!selectedCount}
              >
                Delete selected
              </button>
              <button
                type="button"
                className="wtp-btn-primary px-3 py-2"
                onClick={() => openCompare(selectedIds)}
                disabled={selectedCount !== 2}
              >
                Compare
              </button>
              <button type="button" className="wtp-btn-ghost px-3 py-2" onClick={clearSelection}>
                Clear
              </button>
            </div>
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
                  {pendingDelete.bulkIds?.length > 1
                    ? `Delete ${pendingDelete.bulkIds.length} selected runs? This cannot be undone.`
                    : (
                      <>
                        Delete <span className="font-semibold">{pendingDelete.label}</span>? This cannot be undone.
                      </>
                    )}
                </p>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button type="button" className="wtp-btn-ghost px-3 py-1.5" onClick={() => setPendingDelete(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="wtp-btn-primary px-3 py-1.5"
                    onClick={async () => {
                      const ids = pendingDelete.bulkIds || [pendingDelete.id];
                      try {
                        setDeletingIds((prev) => {
                          const next = { ...prev };
                          ids.forEach((id) => {
                            next[id] = true;
                          });
                          return next;
                        });
                        await Promise.all(ids.map((id) => deleteTestRun(id).catch(() => null)));
                        setRuns((prev) => prev.filter((item) => !ids.includes(item.id)));
                        setArchivedIds((prev) => {
                          const next = new Set(prev);
                          ids.forEach((id) => next.delete(id));
                          return next;
                        });
                        setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
                        setPendingDelete(null);
                      } catch (e) {
                        const msg = e?.response?.data?.message || e?.message || "Failed to delete test";
                        setError(msg);
                      } finally {
                        setDeletingIds((prev) => {
                          const next = { ...prev };
                          ids.forEach((id) => delete next[id]);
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

      {folderModal.open
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close folder modal"
                onClick={() => setFolderModal({ open: false, folderName: "", creating: false, error: "" })}
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <h3 className="text-lg font-semibold text-slate-900">Add to folder</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Put the selected runs into a shared folder so you can group pages from the same website.
                </p>

                <div className="mt-4">
                  <label className="text-xs font-semibold text-slate-700">Folder name</label>
                  <input
                    className="wtp-input mt-2"
                    value={folderModal.folderName}
                    onChange={(e) =>
                      setFolderModal((prev) => ({ ...prev, folderName: e.target.value, error: "" }))
                    }
                    placeholder="e.g. wytlabs.com / landing pages"
                  />
                  <p className="mt-2 text-xs text-slate-500">
                    You can create a new folder by typing a new name, or reuse an existing one.
                  </p>
                </div>

                {folderModal.error ? (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {folderModal.error}
                  </div>
                ) : null}

                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="wtp-btn-ghost px-3 py-1.5"
                    onClick={() => setFolderModal({ open: false, folderName: "", creating: false, error: "" })}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="wtp-btn-primary px-3 py-1.5"
                    disabled={folderModal.creating}
                    onClick={async () => {
                      const nextFolder = normalizeFolderName(folderModal.folderName);
                      if (!nextFolder) {
                        setFolderModal((prev) => ({ ...prev, error: "Folder name is required." }));
                        return;
                      }

                      setFolderModal((prev) => ({ ...prev, creating: true, error: "" }));
                      try {
                        setFolderMap((prev) => {
                          const next = { ...prev };
                          selectedIds.forEach((id) => {
                            next[id] = nextFolder;
                          });
                          return next;
                        });
                        clearSelection();
                        setFolderModal({ open: false, folderName: "", creating: false, error: "" });
                      } finally {
                        setFolderModal((prev) => ({ ...prev, creating: false }));
                      }
                    }}
                  >
                    Save folder
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {compareModal.open
        ? createPortal(
            <div className="fixed inset-0 z-[220] overflow-hidden p-4 overscroll-contain sm:p-6">
              <button
                type="button"
                className="absolute inset-0 z-0 bg-slate-900/55"
                aria-label="Close compare modal"
                onClick={() => setCompareModal({ open: false, loading: false, error: "", left: null, right: null })}
              />
              <div className="relative z-10 mx-auto flex h-full w-full items-center justify-center">
                <div className="relative flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.22)]">
                  <div className="shrink-0 border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Compare runs</div>
                        <h3 className="mt-1 text-2xl font-semibold text-slate-900">Side-by-side comparison</h3>
                      </div>
                      <button
                        type="button"
                        className="rounded-full p-2 text-rose-500 transition hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => setCompareModal({ open: false, loading: false, error: "", left: null, right: null })}
                        aria-label="Close compare"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                    {compareModal.loading ? (
                      <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                        <Loader />
                        Loading comparison...
                      </div>
                    ) : compareModal.error ? (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {compareModal.error}
                      </div>
                    ) : compareModal.left && compareModal.right ? (
                      <div className="space-y-4">
                        {compareInsight ? (
                          <div
                            className={[
                              "rounded-2xl border p-4 shadow-sm",
                              compareInsight.tone === "positive"
                                ? "border-emerald-200 bg-emerald-50/80"
                                : compareInsight.tone === "neutral"
                                  ? "border-slate-200 bg-slate-50"
                                  : "border-indigo-200 bg-indigo-50/80",
                            ].join(" ")}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                                  Insight
                                </div>
                                <div className="mt-1 text-base font-semibold text-slate-900">
                                  {compareInsight.title}
                                </div>
                              </div>
                              <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                Compare summary
                              </span>
                            </div>
                            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
                              {compareInsight.body}
                            </p>
                          </div>
                        ) : null}

                        <div className="grid gap-3 lg:grid-cols-2">
                          {[compareModal.left, compareModal.right].map((run, index) => (
                            <div
                              key={run.id}
                              className={[
                                "rounded-2xl border bg-gradient-to-b p-4 shadow-sm transition",
                                index === 0
                                  ? "border-indigo-200 from-white to-indigo-50/60"
                                  : "border-sky-200 from-white to-sky-50/60",
                              ].join(" ")}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                                    {index === 0 ? "Run A" : "Run B"}
                                  </div>
                                  <div className="mt-1 text-lg font-semibold text-slate-900">
                                    {run.name || hostOf(run.url)}
                                  </div>
                                  <div className="mt-1 text-xs text-slate-500">{run.url}</div>
                                </div>
                                <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                                  {index === 0 ? "Left" : "Right"}
                                </span>
                              </div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                <div className="rounded-xl border bg-white/90 p-3 shadow-sm">
                                  <div className="text-xs font-semibold text-slate-500">Screenshots</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">{run.screenshots?.length || 0}</div>
                                </div>
                                <div className="rounded-xl border bg-white/90 p-3 shadow-sm">
                                  <div className="text-xs font-semibold text-slate-500">Duration</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">{formatDuration(durationMs(run))}</div>
                                </div>
                                <div className="rounded-xl border bg-white/90 p-3 shadow-sm">
                                  <div className="text-xs font-semibold text-slate-500">Network</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">{run.networkIssues?.length || 0}</div>
                                </div>
                                <div className="rounded-xl border bg-white/90 p-3 shadow-sm">
                                  <div className="text-xs font-semibold text-slate-500">Console</div>
                                  <div className="mt-1 text-2xl font-semibold text-slate-900">{run.consoleErrors?.length || 0}</div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900">Quick differences</div>
                              <div className="text-xs text-slate-500">A quick read on what changed between the two runs.</div>
                            </div>
                          </div>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {compareSummary?.map((item) => (
                              <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 shadow-sm">
                                <div className="text-xs font-semibold text-slate-500">{item.label}</div>
                                <div className="mt-1 grid grid-cols-2 gap-2 text-sm">
                                  <div>
                                    <div className="text-[11px] uppercase tracking-[0.08em] text-slate-400">Left</div>
                                    <div className="font-semibold text-slate-900">{item.left}</div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] uppercase tracking-[0.08em] text-slate-400">Right</div>
                                    <div className="font-semibold text-slate-900">{item.right}</div>
                                  </div>
                                </div>
                                {item.delta != null ? (
                                  <div className="mt-2 text-[11px] font-semibold text-slate-500">
                                    Delta: {item.label === "Duration" ? formatDuration(Math.abs(item.delta)) : `${item.delta > 0 ? "+" : ""}${item.delta}`}
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {groupedRuns.length ? (
        <div className={showGroupGrid ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : isDrilldownGrouping ? "space-y-5" : "space-y-4"}>
          {isDrilldownGrouping && activeFolderKey ? (
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50"
                onClick={() => setActiveFolderKey("")}
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5l-5 5 5 5" />
                </svg>
                {groupBackLabel}
              </button>
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{groupOpenStateLabel}</div>
                <div className="truncate text-sm font-semibold text-slate-900">
                  {groupedRuns.find((g) => g.key === activeFolderKey)?.label || groupTitle}
                </div>
              </div>
            </div>
          ) : null}
          {groupedRuns.map((group) => (
            <section
              key={group.key}
              className={[
                showGroupGrid ? "h-full" : "space-y-4",
                isDrilldownGrouping && activeFolderKey && activeFolderKey !== group.key ? "hidden" : "",
              ].join(" ")}
            >
            {groupBy !== "none" ? (
              <button
                type="button"
                className={[
                  "group relative flex min-h-[124px] w-full items-center justify-between gap-4 overflow-hidden rounded-[18px] border border-indigo-100 bg-white px-5 pb-4 pt-4 text-left shadow-[0_5px_12px_rgba(15,23,42,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[0_8px_16px_rgba(99,102,241,0.08)]",
                  isDrilldownGrouping ? "max-w-none" : "max-w-[1040px]",
                  isDrilldownGrouping && expandedFolders.has(group.key)
                    ? "bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/50"
                    : "hover:bg-indigo-50/25",
                ].join(" ")}
                onClick={() => toggleFolderGroup(group.key)}
              >
                <div className="pointer-events-none absolute left-5 top-0 h-2.5 w-14 rounded-b-md bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400" />

                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="grid h-7 w-7 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4.2c.7 0 1.4.3 1.8.8l.8 1.2c.4.5 1 .8 1.6.8H18.5A2.5 2.5 0 0 1 21 10.3v6.2A2.5 2.5 0 0 1 18.5 19H5.5A2.5 2.5 0 0 1 3 16.5v-9Z" />
                      </svg>
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                          {group.label}
                        </div>
                        <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {group.items.length}
                        </span>
                      </div>
                      {isDrilldownGrouping ? (
                        <div className="mt-2 text-xs text-slate-500">
                          {activeFolderKey === group.key ? groupBackLabel : groupOpenLabel}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
                {isDrilldownGrouping ? (
                  <span
                      className={[
                        "shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                        activeFolderKey === group.key
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-indigo-100 bg-white text-indigo-700",
                      ].join(" ")}
                    >
                    {activeFolderKey === group.key ? "Open" : "Closed"}
                  </span>
                ) : null}
                {isDrilldownGrouping ? (
                  <span
                    className={[
                      "ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-md border bg-white text-slate-500 transition-transform duration-200",
                      activeFolderKey === group.key
                        ? "rotate-90 border-indigo-200 text-indigo-600"
                        : "border-indigo-100 group-hover:border-indigo-200 group-hover:text-indigo-700",
                    ].join(" ")}
                  >
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 5l5 5-5 5" />
                    </svg>
                  </span>
                ) : null}
              </button>
            ) : null}
            {groupBy === "none" || !isDrilldownGrouping || activeFolderKey === group.key ? (
              <div className={isDrilldownGrouping ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"}>
                {group.items.map((t) => (
                  <TestCard
                    key={t.id}
                    test={{
                      ...t,
                      project: hostOf(t.url),
                      folder: folderMap[t.id] || folderOf(t.url),
                      durationMs: durationMs(t),
                      errorCount: getErrorCount(t),
                      selectable: true,
                      selected: selectedIds.includes(t.id),
                      deleting: Boolean(deletingIds[t.id]),
                      archiving: Boolean(archivingIds[t.id]),
                      onToggleSelect: toggleSelected,
                      onArchive: async (id) => {
                        await bulkArchive([id]);
                      },
                      onDelete: async (id, label) => {
                        setPendingDelete({ id, label, bulkIds: [id] });
                      },
                    }}
                  />
                ))}
              </div>
            ) : null}
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-8 text-sm text-slate-600 shadow-sm">
          <div className="text-base font-semibold text-slate-900">No runs found</div>
          <div className="mt-1">Try clearing filters, showing archived runs, or run a new test.</div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link to="/new-test" className="wtp-btn-primary inline-flex px-4 py-2">
              Run a test
            </Link>
            {selectedCount ? (
              <button type="button" className="wtp-btn-ghost inline-flex px-4 py-2" onClick={clearSelection}>
                Clear selection
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
