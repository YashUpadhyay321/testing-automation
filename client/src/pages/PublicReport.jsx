import { Link, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import Loader from "../components/Loader";
import ScreenshotGrid from "../components/ScreenshotGrid";
import SectionCard from "../components/SectionCard";
import { getTestRun } from "../services/api";
import { buildInsights } from "../utils/insights";

function formatDurationMs(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const ms = Math.max(0, end - start);
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${r}s`;
}

function reportMarkdown({ id, test }) {
  const duration = formatDurationMs(test.createdAt, test.finishedAt) || "-";
  const insights = buildInsights(test);

  const lines = [
    `# WebTestPro Report`,
    ``,
    `- **Name:** ${test.name || "Website test"}`,
    `- **URL:** ${test.url || "-"}`,
    `- **Run ID:** ${id}`,
    `- **Status:** ${test.status || "-"}`,
    `- **Duration:** ${duration}`,
    ``,
    `## Summary`,
    `- Screenshots: ${test?.screenshots?.length || 0}`,
    `- Network issues: ${test?.networkIssues?.length || 0}`,
    `- Console errors: ${test?.consoleErrors?.length || 0}`,
    ``,
    `## Insights (Risk: ${insights.risk})`,
    ...(insights.items || []).slice(0, 8).flatMap((it) => [`- **${it.title}**: ${it.detail}`]),
    ``,
    `---`,
    `Generated: ${new Date().toISOString()}`,
    `Source: ${window.location.href}`,
  ];

  return lines.join("\n");
}

export default function PublicReport() {
  const { id } = useParams();
  const [test, setTest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareState, setShareState] = useState("idle"); // idle | working | copied | shared | error

  const shareUrl = useMemo(() => `${window.location.origin}/share/${id}`, [id]);
  const wantsPrint = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("print") === "1";
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const data = await getTestRun(id);
        if (!alive) return;
        setTest(data);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || "Failed to load report");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (!test || !wantsPrint) return;
    const t = setTimeout(() => {
      try {
        window.print();
      } catch {
        // ignore
      }
    }, 250);
    return () => clearTimeout(t);
  }, [test, wantsPrint]);

  async function share() {
    if (!test) return;
    setShareState("working");
    const md = reportMarkdown({ id, test });
    const title = `WebTestPro report: ${test?.name || "Website test"}`;

    try {
      if (navigator.share) {
        const file = new File([md], `webtestpro-run-${id}.md`, { type: "text/markdown" });
        await navigator.share({ title, text: md.length > 6000 ? `${md.slice(0, 6000)}\n\n(Truncated)` : md, url: shareUrl, files: [file] });
        setShareState("shared");
        setTimeout(() => setShareState("idle"), 1200);
        return;
      }
    } catch {
      // fall back
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 1200);
    } catch {
      setShareState("error");
      setTimeout(() => setShareState("idle"), 1500);
    }
  }

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
        <Loader />
        Loading report...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <div className="text-xl font-semibold text-slate-900">Shared report</div>
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        <Link className="wtp-link" to="/login">
          Go to WebTestPro
        </Link>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="space-y-2">
        <div className="text-xl font-semibold text-slate-900">Shared report</div>
        <div className="text-sm text-slate-600">No report found.</div>
      </div>
    );
  }

  const duration = formatDurationMs(test.createdAt, test.finishedAt) || "—";
  const { risk, items } = buildInsights(test);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Shared report</div>
          <div className="mt-1 truncate text-xl font-semibold text-slate-900">{test.name || "Website test"}</div>
          <div className="mt-1 truncate text-sm text-slate-600">{test.url}</div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
            <span className="rounded-full bg-slate-100 px-2 py-1">Run: {id}</span>
            <span className="rounded-full bg-slate-100 px-2 py-1">Status: {test.status}</span>
            <span className="rounded-full bg-slate-100 px-2 py-1">Duration: {duration}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            className="wtp-btn-primary px-3 py-2"
            onClick={share}
            disabled={shareState === "working"}
            title={navigator.share ? "Share report" : "Copy share link"}
          >
            {shareState === "working"
              ? "Sharing..."
              : shareState === "copied"
                ? "Link Copied!"
                : shareState === "shared"
                  ? "Shared!"
                  : shareState === "error"
                    ? "Failed"
                    : "Share"}
          </button>
          <button
            type="button"
            className="wtp-btn-ghost px-3 py-2"
            onClick={() => {
              try {
                window.print();
              } catch {
                // ignore
              }
            }}
            title="Download as PDF (opens print dialog)"
          >
            Download PDF
          </button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <div className="wtp-card-soft p-4 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Screenshots</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{test.screenshots?.length || 0}</div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Network issues</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{test.networkIssues?.length || 0}</div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Console errors</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{test.consoleErrors?.length || 0}</div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Risk</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{risk}</div>
              </div>
            </div>
          </div>

          <SectionCard title="Insights" description="Quick recommendations from this run.">
            <ul className="space-y-2">
              {(items || []).slice(0, 6).map((it) => (
                <li key={it.title} className="rounded-xl border bg-white p-3">
                  <div className="text-sm font-semibold text-slate-900">{it.title}</div>
                  <div className="mt-1 text-sm text-slate-600">{it.detail}</div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </aside>

        <div className="lg:col-span-8">
          <SectionCard title="Screenshots" description="Click any image to open it full-size. Use ←/→ to navigate.">
            <ScreenshotGrid screenshots={test.screenshots} />
          </SectionCard>
        </div>
      </div>

      <div className="text-xs text-slate-500">
        Opened from a share link. To create new tests,{" "}
        <Link className="wtp-link" to="/login">
          sign in to WebTestPro
        </Link>
        .
      </div>
    </div>
  );
}
