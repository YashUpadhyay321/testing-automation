import { Link } from "react-router-dom";
import TestCard from "../components/TestCard";

export default function Dashboard() {
  // Step 1: dashboard is static. Step 6 will load history from the server.
  const demo = [
    {
      id: "demo",
      url: "https://example.com",
      status: "queued",
      createdAt: new Date().toISOString(),
      results: [],
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Dashboard</h2>
          <p className="text-sm text-slate-600">Your recent test runs</p>
        </div>
        <Link
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          to="/new-test"
        >
          New Test
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {demo.map((t) => (
          <TestCard key={t.id} test={t} />
        ))}
      </div>
    </div>
  );
}

