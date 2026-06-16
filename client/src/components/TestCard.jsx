import { Link, useNavigate } from "react-router-dom";

function formatCreatedAt(value) {
  if (!value) return "-";
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "-";
  return new Date(time).toLocaleString();
}

function IconButton({ className = "", title, ariaLabel, onClick, disabled, variant = "neutral", children }) {
  const tone =
    variant === "danger"
      ? "border-rose-200 bg-white text-rose-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
      : variant === "primary"
        ? "border-indigo-200 bg-white text-indigo-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
        : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700";

  return (
    <button
      type="button"
      className={`inline-flex h-10 w-10 items-center justify-center rounded-full border shadow-sm transition ${tone} ${className}`}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function ArrowRight() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 5l5 5-5 5" />
    </svg>
  );
}

function ArrowUpTray() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 14V6m0 0l-3 3m3-3 3 3" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 15.5h12" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 5h12" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 5V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 5l.5 10a1.5 1.5 0 0 0 1.5 1.5h3a1.5 1.5 0 0 0 1.5-1.5l.5-10" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 8v5m3-5v5" />
    </svg>
  );
}

export default function TestCard({ test }) {
  const navigate = useNavigate();
  const selectable = Boolean(test?.selectable);
  const selected = Boolean(test?.selected);
  const screenshotCount =
    typeof test?.screenshotCount === "number"
      ? test.screenshotCount
      : Array.isArray(test?.screenshots)
        ? test.screenshots.length
        : 0;

  const status = String(test?.status || "").toLowerCase();
  const statusCls =
    status === "completed"
      ? "wtp-badge-success"
      : status === "failed"
        ? "wtp-badge-danger"
        : status === "running"
          ? "wtp-badge-warning"
          : "wtp-badge-muted";

  return (
    <div
      className="group relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.08)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_22px_50px_rgba(99,102,241,0.14)]"
      onClick={() => navigate(`/results/${test.id}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          navigate(`/results/${test.id}`);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Open results for ${test.name || "Website test"}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 opacity-90" />
      <div className="pointer-events-none absolute -right-16 -top-16 h-36 w-36 rounded-full bg-indigo-50/40 blur-3xl" />

      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-[auto,minmax(0,1fr),auto] gap-3">
          {selectable ? (
            <button
              type="button"
              className={[
                "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-sm transition",
                selected
                  ? "border-indigo-300 bg-indigo-600 text-white shadow-indigo-100"
                  : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:text-indigo-700",
              ].join(" ")}
              onClick={(e) => {
                e.stopPropagation();
                test.onToggleSelect?.(test.id);
              }}
              aria-label={selected ? "Deselect run" : "Select run"}
              title={selected ? "Deselect run" : "Select run"}
            >
              {selected ? (
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5l3.2 3.2L15.5 6.5" />
                </svg>
              ) : null}
            </button>
          ) : (
            <div className="h-9 w-9" />
          )}

          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[18px] font-semibold tracking-tight text-slate-900">
                  {test.name || "Website test"}
                </div>
                <div className="mt-1 truncate text-xs text-slate-500">{test.url}</div>
                <div className="mt-1 text-xs text-slate-500">{formatCreatedAt(test.createdAt)}</div>
              </div>
              <span className={`${statusCls} mt-0.5 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize shadow-sm`}>
                {test.status}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {test.project ? (
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  Project: {test.project}
                </span>
              ) : null}
              {test.folder ? (
                <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100">
                  Folder: {test.folder}
                </span>
              ) : null}
              {typeof test.durationMs === "number" ? (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                  Duration: {Math.round(test.durationMs / 1000)}s
                </span>
              ) : null}
              {typeof test.errorCount === "number" ? (
                <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-100">
                  Errors: {test.errorCount}
                </span>
              ) : null}
            </div>

            {status === "failed" && test.errorMessage ? (
              <div className="mt-3 line-clamp-2 rounded-2xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
                {test.errorMessage}
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 items-start gap-2">
            {typeof test.onArchive === "function" ? (
              <IconButton
                title="Archive test"
                ariaLabel="Archive test"
                onClick={(e) => {
                  e.stopPropagation();
                  test.onArchive(test.id, test.name || "this test");
                }}
                disabled={Boolean(test.archiving)}
                variant="primary"
              >
                {test.archiving ? <span className="text-xs font-semibold">...</span> : <ArrowUpTray />}
              </IconButton>
            ) : null}
            {typeof test.onDelete === "function" ? (
              <IconButton
                title="Delete test"
                ariaLabel="Delete test"
                onClick={(e) => {
                  e.stopPropagation();
                  test.onDelete(test.id, test.name || "this test");
                }}
                disabled={Boolean(test.deleting)}
                variant="danger"
              >
                {test.deleting ? <span className="text-xs font-semibold">...</span> : <TrashIcon />}
              </IconButton>
            ) : null}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-3 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex h-7 items-center rounded-full bg-white px-2.5 font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200">
                {screenshotCount}
              </span>
              <span>{screenshotCount === 1 ? "screenshot" : "screenshots"}</span>
            </div>
            <div className="text-xs text-slate-500">
              {typeof test.durationMs === "number" ? `Duration: ${Math.round(test.durationMs / 1000)}s` : null}
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              {typeof test.errorCount === "number" ? `${test.errorCount} errors` : "No errors"}
            </div>
            <Link
              className="relative inline-flex items-center gap-2 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
              to={`/results/${test.id}`}
              onClick={(e) => e.stopPropagation()}
            >
              View results
              <span className="text-slate-400 transition group-hover:translate-x-0.5">
                <ArrowRight />
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
