import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";

function firstScreenshot(test) {
  return test?.screenshots?.[0] || null;
}

export default function TestCard({ test }) {
  const navigate = useNavigate();
  const hero = firstScreenshot(test);
  const thumb = test?.thumbnailPublicPath || null;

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
      className="wtp-card group relative cursor-pointer p-4 transition hover:-translate-y-0.5 hover:shadow-md"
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
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{test.name || "Website test"}</div>
          <div className="mt-1 truncate text-xs text-slate-500">{test.url}</div>
          <div className="mt-1 text-xs text-slate-500">{new Date(test.createdAt).toLocaleString()}</div>
          {status === "failed" && test.errorMessage ? (
            <div className="mt-2 line-clamp-2 text-xs text-rose-700">{test.errorMessage}</div>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {typeof test.onDelete === "function" ? (
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-700"
              onClick={(e) => {
                e.stopPropagation();
                test.onDelete(test.id, test.name || "this test");
              }}
              title="Delete test"
              aria-label="Delete test"
              disabled={Boolean(test.deleting)}
            >
              {test.deleting ? "..." : "🗑"}
            </button>
          ) : null}
          <span className={statusCls}>{test.status}</span>
        </div>
      </div>

      {hero || thumb ? (
        <div className="mt-4 overflow-hidden rounded-xl border bg-white">
          <img
            className="block h-40 w-full object-cover"
            src={`${api.defaults.baseURL}${(hero || {}).publicPath || thumb}`}
            alt="Test screenshot"
            loading="lazy"
          />
        </div>
      ) : null}

      <div className="mt-4">
        <Link
          className="relative inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
          to={`/results/${test.id}`}
          onClick={(e) => e.stopPropagation()}
        >
          View results
          <span className="text-slate-400">-&gt;</span>
        </Link>
      </div>
    </div>
  );
}
