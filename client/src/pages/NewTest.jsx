import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { startTest } from "../services/api";
import Loader from "../components/Loader";

export default function NewTest() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("https://example.com");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await startTest(url);
      navigate(`/results/${data.id}`, { state: { test: data } });
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to start test");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h2 className="text-xl font-semibold">New Test</h2>
        <p className="text-sm text-slate-600">Enter a URL to start testing.</p>
      </div>

      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded-xl border bg-white p-4"
      >
        <div>
          <label className="text-sm font-medium">Website URL</label>
          <input
            className="mt-1 w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-slate-200"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
          />
        </div>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <button
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          type="submit"
          disabled={loading}
        >
          {loading ? <Loader /> : null}
          Start Test
        </button>
      </form>
    </div>
  );
}

