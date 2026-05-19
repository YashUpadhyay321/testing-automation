import { Link, useLocation, useParams } from "react-router-dom";

export default function Results() {
  const { id } = useParams();
  const location = useLocation();

  // Step 1: results come from navigation state (no GET endpoint yet).
  const test = location.state?.test;

  if (!test) {
    return (
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Results</h2>
        <p className="text-sm text-slate-600">
          No result data found for <span className="font-mono">{id}</span>.
        </p>
        <Link
          className="text-sm font-medium text-slate-900 underline"
          to="/dashboard"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Results</h2>
        <p className="text-sm text-slate-600">{test.url}</p>
        <p className="mt-1 text-xs text-slate-500">Status: {test.status}</p>
      </div>

      <div className="rounded-xl border bg-white p-4">
        <p className="text-sm text-slate-600">
          Step 2 will add real screenshots + viewport testing.
        </p>
      </div>
    </div>
  );
}

