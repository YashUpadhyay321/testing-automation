import { Link } from "react-router-dom";

export default function TestCard({ test }) {
  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{test.url}</div>
          <div className="mt-1 text-xs text-slate-500">
            {new Date(test.createdAt).toLocaleString()}
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
          {test.status}
        </span>
      </div>

      <div className="mt-4">
        <Link
          className="text-sm font-medium text-slate-900 underline"
          to={`/results/${test.id}`}
          state={{ test }}
        >
          View results
        </Link>
      </div>
    </div>
  );
}

