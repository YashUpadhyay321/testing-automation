import { Link, useNavigate, useParams } from "react-router-dom";
import ScreenshotGrid from "../components/ScreenshotGrid";
import { useEffect, useState } from "react";
import Loader from "../components/Loader";
import { getTestRun } from "../services/api";
import Tabs from "../components/Tabs";
import SectionCard from "../components/SectionCard";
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

function loadUserNotesFromStorage(runId) {
  try {
    const raw = localStorage.getItem(`wtp:results-notes:${runId}`);
    if (!raw) return { notesText: "", fixes: [] };
    const parsed = JSON.parse(raw);
    return {
      notesText: typeof parsed?.notesText === "string" ? parsed.notesText : "",
      fixes: Array.isArray(parsed?.fixes)
        ? parsed.fixes
            .filter((f) => f && typeof f.text === "string")
            .map((f) => ({
              id:
                typeof f.id === "string"
                  ? f.id
                  : crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
              text: f.text,
              done: Boolean(f.done),
            }))
        : [],
    };
  } catch {
    return { notesText: "", fixes: [] };
  }
}

function persistUserNotesToStorage(runId, nextNotesText, nextFixes) {
  try {
    localStorage.setItem(
      `wtp:results-notes:${runId}`,
      JSON.stringify({ notesText: nextNotesText, fixes: nextFixes })
    );
  } catch {
    // ignore
  }
}

export default function Results() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [test, setTest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("screenshots");
  const [notesText, setNotesText] = useState(() => loadUserNotesFromStorage(id).notesText);
  const [fixText, setFixText] = useState("");
  const [fixes, setFixes] = useState(() => loadUserNotesFromStorage(id).fixes);
  const [reviewTab, setReviewTab] = useState("insights");
  const [insightsExpanded, setInsightsExpanded] = useState(false);
  const [shareState, setShareState] = useState("idle"); // idle | working | copied | shared | error

  const githubRepo = import.meta.env.VITE_GITHUB_REPO; // e.g. "YashUpadhyay321/testing-tool"

  function getHostFromUrl(value) {
    try {
      return new URL(value).hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  function isInternalApiTraffic(issue) {
    const testHost = getHostFromUrl(test?.url);
    const issueHost = getHostFromUrl(issue?.url);
    if (!testHost || !issueHost) return false;

    const isSameHost = issueHost === testHost;
    const isSameRootDomain =
      issueHost === testHost ||
      issueHost.endsWith(`.${testHost}`) ||
      testHost.endsWith(`.${issueHost}`);

    const isApiLike = issueHost.startsWith("api.") || issueHost.includes(".api.");
    const isSuccessfulSlowCall = issue?.category === "slow" && Number(issue?.status) === 200;

    return isSuccessfulSlowCall && (isSameHost || isSameRootDomain || isApiLike);
  }

  function classifyNetworkIssues(items) {
    const list = Array.isArray(items) ? items : [];
    const failures = list.filter((item) => item?.category === "failed" || item?.category === "http_error");
    const pageLinkedFailures = failures.filter((item) => item?.samePage);
    const otherFailures = failures.filter((item) => !item?.samePage);
    const slowItems = list.filter((item) => item?.category === "slow");
    const hiddenInfo = slowItems.filter((item) => isInternalApiTraffic(item));
    const pageLinkedSlow = slowItems.filter((item) => item?.samePage && !isInternalApiTraffic(item));
    const otherSlow = slowItems.filter((item) => !item?.samePage && !isInternalApiTraffic(item));
    return { failures, pageLinkedFailures, otherFailures, pageLinkedSlow, otherSlow, hiddenInfo };
  }

  const networkView = classifyNetworkIssues(test?.networkIssues);
  const consoleView = (() => {
    const list = Array.isArray(test?.consoleErrors) ? test.consoleErrors : [];
    return {
      realIssues: list.filter((item) => !item?.noise),
      noise: list.filter((item) => Boolean(item?.noise)),
    };
  })();
  const samePageNetwork = (test?.networkIssues || []).filter((item) => item?.samePage);

  function networkIssueLabel(issue) {
    if (!issue) return "";
    if (issue.samePage && (issue.category === "failed" || issue.category === "http_error")) {
      return "Clicked item failed to load";
    }
    if (issue.samePage && issue.category === "slow") {
      return "Current page loaded slowly";
    }
    if (issue.category === "failed") return "Request failed";
    if (issue.category === "http_error") return "HTTP error";
    if (issue.category === "slow") return "Slow response";
    return issue.category || "Network issue";
  }

  function NetworkGroup({ title, items, emptyText, tone = "slate" }) {
    const itemsList = Array.isArray(items) ? items : [];
    const borderClass =
      tone === "rose"
        ? "border-rose-200 bg-rose-50"
        : tone === "amber"
          ? "border-amber-200 bg-amber-50"
          : "border-slate-200 bg-slate-50";
    const headClass =
      tone === "rose"
        ? "text-rose-700"
        : tone === "amber"
          ? "text-amber-700"
          : "text-slate-700";
    const emptyClass =
      tone === "rose"
        ? "text-rose-700"
        : tone === "amber"
          ? "text-amber-800"
          : "text-slate-600";

    return (
      <div className={`rounded-2xl border ${borderClass} p-4`}>
        <div className={`text-sm font-semibold ${headClass}`}>{title}</div>
        {itemsList.length ? (
          <div className="mt-3 max-h-[240px] overflow-y-auto pr-1">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className={`sticky top-0 z-10 ${tone === "slate" ? "bg-slate-50" : "bg-white"} text-xs text-slate-600`}>
                <tr className="border-b">
                  <th className="py-2 pr-3">Browser</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Ms</th>
                  <th className="py-2 pr-3">Page link</th>
                  <th className="py-2 pr-3">URL</th>
                </tr>
              </thead>
              <tbody>
                {itemsList.map((n) => (
                  <tr key={n.id} className="border-b last:border-b-0 align-top">
                    <td className="py-2 pr-3 text-xs text-slate-700">{n.browser}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-xs font-semibold",
                          n.samePage && (n.category === "failed" || n.category === "http_error")
                            ? "bg-rose-100 text-rose-700"
                            : n.samePage
                              ? "bg-amber-100 text-amber-700"
                              : "bg-slate-100 text-slate-700",
                        ].join(" ")}
                      >
                        {networkIssueLabel(n)}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-700">{n.status ?? "-"}</td>
                    <td className="py-2 pr-3 text-xs text-slate-700">
                      {typeof n.durationMs === "number" ? n.durationMs : "-"}
                    </td>
                    <td className="py-2 pr-3">
                      {n.samePage ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          linked
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          other
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="max-w-[520px] break-words text-xs text-slate-900">{n.url}</div>
                      {n.samePage && (n.category === "failed" || n.category === "http_error") ? (
                        <div className="mt-1 text-xs font-semibold text-rose-600">
                          This looks like a page-linked load failure.
                        </div>
                      ) : null}
                      {n.message ? (
                        <div className="mt-1 max-w-[520px] whitespace-pre-wrap break-words text-xs text-slate-500">
                          {n.message}
                        </div>
                      ) : n.failure ? (
                        <div className="mt-1 max-w-[520px] whitespace-pre-wrap break-words text-xs text-slate-500">
                          {n.failure}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={`mt-2 text-sm ${emptyClass}`}>{emptyText}</div>
        )}
      </div>
    );
  }

  function issueTemplate() {
    const lines = [
      `URL: ${test?.url || "-"}`,
      `Run ID: ${id}`,
      "",
      "## Summary",
      `- Screenshots: ${test?.screenshots?.length || 0}`,
      `- Network issues: ${networkView.failures.length + networkView.pageLinkedSlow.length + networkView.otherSlow.length}`,
      `- Same-page network issues: ${samePageNetwork.length}`,
      `- Page-linked failures: ${networkView.pageLinkedFailures.length}`,
      `- Page-linked slow loads: ${networkView.pageLinkedSlow.length}`,
      `- Hidden slow internal API calls: ${networkView.hiddenInfo.length}`,
      `- Console errors: ${consoleView.realIssues.length}`,
      `- Console noise: ${consoleView.noise.length}`,
      "",
      "## Notes",
      "- Add repro steps / expected vs actual.",
    ];
    return lines.join("\n");
  }

  const duration = test ? formatDurationMs(test.createdAt, test.finishedAt) : null;
  const insights = test ? buildInsights(test) : { risk: "Low", items: [] };
  const browserCount = test?.options?.browsers?.length || 0;
  const viewportCount = test?.options?.viewports?.length || 0;
  const screenshotsCount = test?.screenshots?.length || 0;
  const statusTone =
    test?.status === "failed"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : test?.status === "completed"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-indigo-200 bg-indigo-50 text-indigo-700";

  function reportMarkdown() {
    const shareUrl = `${window.location.origin}/share/${id}`;
    const apiBase = import.meta.env.VITE_API_BASE_URL || window.location.origin;

    const host = (() => {
      try {
        return new URL(test.url).hostname;
      } catch {
        return test?.url || "website";
      }
    })();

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
      `- Network issues: ${networkView.failures.length + networkView.pageLinkedSlow.length + networkView.otherSlow.length}`,
      `- Same-page network issues: ${samePageNetwork.length}`,
      `- Page-linked failures: ${networkView.pageLinkedFailures.length}`,
      `- Page-linked slow loads: ${networkView.pageLinkedSlow.length}`,
      `- Hidden slow internal API calls: ${networkView.hiddenInfo.length}`,
      `- Console errors: ${consoleView.realIssues.length}`,
      `- Console noise: ${consoleView.noise.length}`,
      ``,
      `## Insights (Risk: ${insights.risk})`,
      ...(insights.items || []).slice(0, 8).flatMap((it) => [`- **${it.title}**: ${it.detail}`]),
      ``,
      `## Bug Fixes / Notes`,
    ];

    if ((fixes || []).length) {
      lines.push(`### Fixes`);
      for (const f of fixes) {
        lines.push(`- [${f.done ? "x" : " "}] ${String(f.text || "").trim()}`);
      }
      lines.push(``);
    }

    if (notesText.trim()) {
      lines.push(`### Notes`);
      lines.push(notesText.trim());
      lines.push(``);
    }

    lines.push(`---`);
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push(`Share: ${shareUrl}`);
    lines.push(`Source (internal): ${window.location.href}`);
    lines.push(`Host: ${host}`);

    const screenshots = (test?.screenshots || []).map((s) => {
      const p = s?.publicPath;
      if (!p) return null;
      if (/^https?:\/\//i.test(p)) return p;
      const sep = p.startsWith("/") ? "" : "/";
      return `${apiBase}${sep}${p}`;
    }).filter(Boolean);

    if (screenshots.length) {
      lines.push(``);
      lines.push(`## Screenshots`);
      for (const u of screenshots.slice(0, 25)) lines.push(`- ${u}`);
      if (screenshots.length > 25) lines.push(`- ...and ${screenshots.length - 25} more`);
    }

    return lines.join("\n");
  }

  async function shareReport() {
    setShareState("working");
    const md = reportMarkdown();
    const shareUrl = `${window.location.origin}/share/${id}`;
    const title = `WebTestPro report: ${test?.name || "Website test"}`;

    try {
      if (navigator.share) {
        const shortText = md.length > 6000 ? `${md.slice(0, 6000)}\n\n(Report truncated in share)` : md;
        const file = new File([md], `webtestpro-run-${id}.md`, { type: "text/markdown" });
        await navigator.share({ title, text: shortText, url: shareUrl, files: [file] });
        setShareState("shared");
        setTimeout(() => setShareState("idle"), 1200);
        return;
      }
    } catch {
      // fall back to clipboard
    }

    try {
      await navigator.clipboard.writeText(`${shareUrl}\n\n${md}`);
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 1200);
    } catch {
      setShareState("error");
      setTimeout(() => setShareState("idle"), 1500);
    }
  }

  function downloadPdf() {
    try {
      const url = `${window.location.origin}/share/${id}?print=1`;
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      // ignore
    }
  }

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
        setError(e?.response?.data?.message || "Failed to load results");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    persistUserNotesToStorage(id, notesText, fixes);
  }, [id, notesText, fixes]);

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
        <Loader />
        Loading results...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <h2 className="text-xl font-semibold text-slate-900">Results</h2>
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
          {error}
        </div>
        <Link className="wtp-link" to="/dashboard">
          Back to dashboard
        </Link>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="space-y-3">
        <h2 className="text-xl font-semibold text-slate-900">Results</h2>
        <p className="text-sm text-slate-600">
          No result data found for <span className="font-mono">{id}</span>.
        </p>
        <Link
          className="wtp-link"
          to="/dashboard"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="wtp-card-soft overflow-hidden border border-indigo-100/70 bg-gradient-to-r from-white via-white to-indigo-50/35 p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-indigo-700">
              Results report
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                {test.status === "failed" ? "Needs attention" : "Completed run"}
              </div>
              <h1 className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
                {test.name || "Website test"}
              </h1>
              <p className="mt-2 max-w-3xl truncate text-sm text-slate-600">
                {test.url}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusTone}`}>
                {test.status}
              </span>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                Duration: {duration || "—"}
              </span>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                {screenshotsCount} screenshots
              </span>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                {browserCount} browsers
              </span>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                {viewportCount} viewports
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="wtp-btn-ghost px-3 py-2"
            >
              ← Back
            </button>
            <button
              type="button"
              className="wtp-btn-primary px-3 py-2"
              onClick={shareReport}
              title={navigator.share ? "Share report" : "Copy report to clipboard"}
              disabled={shareState === "working"}
            >
              {shareState === "working"
                ? "Sharing..."
                : shareState === "copied"
                  ? "Copied!"
                  : shareState === "shared"
                    ? "Shared!"
                    : shareState === "error"
                      ? "Failed"
                      : "Share Report"}
            </button>
            <button
              type="button"
              className="wtp-btn-ghost px-3 py-2"
              onClick={downloadPdf}
              title="Download as PDF (opens print dialog)"
            >
              Download PDF
            </button>

            {githubRepo ? (
              <a
                className="hidden wtp-btn-primary sm:inline-flex"
                href={(() => {
                  const title = encodeURIComponent(
                    `WebTestPro: Issues on ${new URL(test.url).hostname}`
                  );
                  const body = encodeURIComponent(issueTemplate());
                  return `https://github.com/${githubRepo}/issues/new?title=${title}&body=${body}`;
                })()}
                target="_blank"
                rel="noreferrer"
                title="Open GitHub issue (new)"
              >
                Create Issue
              </a>
            ) : null}
            <Link className="wtp-btn-ghost px-3 py-2" to="/dashboard">
              Dashboard
            </Link>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <aside className="space-y-3 lg:col-span-5">
          {test.status === "failed" && test.errorMessage ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 shadow-sm">
              <div className="font-semibold">Run failed</div>
              <div className="mt-1 whitespace-pre-wrap">{test.errorMessage}</div>
            </div>
          ) : null}
          <div className="wtp-card-soft border border-indigo-100/60 bg-gradient-to-br from-white via-white to-indigo-50/30 p-4 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-500">Status</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {test.status}
                </div>
              </div>
              <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                Run
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="wtp-kpi bg-white/80">
                <div className="text-xs font-semibold text-slate-500">Screenshots</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {screenshotsCount}
                </div>
              </div>
              <div className="wtp-kpi bg-white/80">
                <div className="text-xs font-semibold text-slate-500">Network issues</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {networkView.failures.length + networkView.pageLinkedSlow.length + networkView.otherSlow.length}
                </div>
                {samePageNetwork.length ? (
                  <div className="mt-1 text-[11px] text-slate-500">
                    {samePageNetwork.length} linked to this page
                  </div>
                ) : null}
              </div>
              <div className="wtp-kpi bg-white/80">
                <div className="text-xs font-semibold text-slate-500">Console errors</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {consoleView.realIssues.length}
                </div>
                {consoleView.noise.length ? (
                  <div className="mt-1 text-[11px] text-slate-500">
                    + {consoleView.noise.length} noise
                  </div>
                ) : null}
              </div>
              <div className="wtp-kpi bg-white/80">
                <div className="text-xs font-semibold text-slate-500">Duration</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {duration || "—"}
                </div>
              </div>
            </div>

            {test.options ? (
              <div className="mt-4 space-y-2 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-900">Browsers:</span>{" "}
                  {test.options.browsers?.join(", ")}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Viewports:</span>{" "}
                  {test.options.viewports?.join(", ")}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Slow threshold:</span>{" "}
                  {test.options.slowMs}ms
                </div>
              </div>
            ) : null}
          </div>

          <SectionCard
            title="Run review"
            description="Quick recommendations, notes, and fixes in one place."
            right={
              (() => {
                const { risk } = insights;
                const cls =
                  risk === "High"
                    ? "bg-red-50 text-red-700 ring-red-200"
                    : risk === "Medium"
                      ? "bg-amber-50 text-amber-700 ring-amber-200"
                      : risk === "Low"
                        ? "bg-indigo-50 text-indigo-800 ring-indigo-100"
                        : "bg-slate-100 text-slate-700 ring-slate-200";
                return (
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${cls}`}
                  >
                    Risk: {risk}
                  </span>
                );
              })()
            }
          >
            <Tabs
              activeKey={reviewTab}
              onChange={setReviewTab}
              tabs={[
                { key: "insights", label: "Insights", count: insights.items.length },
                { key: "notes", label: "Notes", count: fixes.length },
              ]}
            />

            <div className="mt-4">
              {reviewTab === "insights" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {insights.items.length
                        ? `${Math.min(insightsExpanded ? insights.items.length : 2, insights.items.length)} of ${insights.items.length} insights`
                        : "No recommendations generated."}
                    </p>
                    {insights.items.length > 2 ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        onClick={() => setInsightsExpanded((value) => !value)}
                      >
                        {insightsExpanded ? "Show less" : "Show more"}
                      </button>
                    ) : null}
                  </div>

                  <ul className="space-y-2">
                    {insights.items
                      .slice(0, insightsExpanded ? 6 : 2)
                      .map((it, index) => (
                        <li
                          key={it.title}
                          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
                        >
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                              {index + 1}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900">
                                {it.title}
                              </div>
                              <div className="mt-1 text-sm leading-5 text-slate-600">
                                {it.detail}
                              </div>
                            </div>
                          </div>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <input
                      className="w-full flex-1 rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none ring-indigo-600/20 focus:ring-2"
                      value={fixText}
                      onChange={(e) => setFixText(e.target.value)}
                      placeholder="Add a fix point (e.g. Lazy-load images on homepage)"
                    />
                    <button
                      type="button"
                      className="wtp-btn-primary px-3 py-2"
                      onClick={() => {
                        const t = fixText.trim();
                        if (!t) return;
                        const newFix = {
                          id:
                            crypto?.randomUUID?.() ||
                            `${Date.now()}-${Math.random().toString(16).slice(2)}`,
                          text: t,
                          done: false,
                        };
                        setFixes((prev) => [newFix, ...(prev || [])]);
                        setFixText("");
                      }}
                    >
                      Add
                    </button>
                  </div>

                  {fixes?.length ? (
                    <ul className="space-y-2">
                      {fixes.map((f) => (
                        <li
                          key={f.id}
                          className="flex items-start justify-between gap-3 rounded-2xl border bg-white p-3 shadow-sm"
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={Boolean(f.done)}
                              onChange={() =>
                                setFixes((prev) =>
                                  (prev || []).map((x) =>
                                    x.id === f.id ? { ...x, done: !x.done } : x
                                  )
                                )
                              }
                            />
                            <span
                              className={`min-w-0 text-sm ${
                                f.done ? "text-slate-400 line-through" : "text-slate-900"
                              }`}
                            >
                              {f.text}
                            </span>
                          </label>
                          <button
                            type="button"
                            className="wtp-btn-ghost px-2 py-1 text-xs"
                            onClick={() =>
                              setFixes((prev) => (prev || []).filter((x) => x.id !== f.id))
                            }
                            title="Remove"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 p-3 text-sm text-slate-600">
                      No fixes added yet.
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-semibold text-slate-500">Notes</div>
                    <textarea
                      className="mt-2 min-h-[108px] w-full rounded-2xl border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none ring-indigo-600/20 focus:ring-2"
                      value={notesText}
                      onChange={(e) => setNotesText(e.target.value)}
                      placeholder="Add repro steps, expected vs actual, references, etc."
                    />
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </aside>

        <div className="lg:col-span-7">
          <div className="wtp-card overflow-hidden">
            <div className="border-b bg-white/80 p-3 backdrop-blur">
              <Tabs
                activeKey={tab}
                onChange={setTab}
                tabs={[
                  {
                    key: "screenshots",
                    label: "Screenshots",
                    count: test.screenshots?.length || 0,
                  },
                  {
                    key: "network",
                    label: "Network",
                    count: networkView.failures.length + networkView.pageLinkedSlow.length + networkView.otherSlow.length,
                  },
                  {
                    key: "console",
                    label: "Console",
                    count: consoleView.realIssues.length,
                  },
                ]}
              />
            </div>

            <div className="p-4 sm:p-6">

          {tab === "screenshots" ? (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">Screenshots</div>
                <div className="mt-1 text-xs text-slate-600">
                  Click any image to open it full-size. Use ?/→ to navigate.
                </div>
              </div>
              <ScreenshotGrid screenshots={test.screenshots} />
            </div>
          ) : null}

          {tab === "network" ? (
            <SectionCard
              title="Network issues"
              description="Failed requests and real HTTP errors. Slow successful API calls are shown below only if they look relevant."
              className="min-h-[560px]"
            >
              <div className="space-y-4">
                <NetworkGroup
                  title="Page-linked failures"
                  items={networkView.pageLinkedFailures}
                  emptyText="No page-linked failures found."
                  tone="rose"
                />
                <NetworkGroup
                  title="Page-linked slow loads"
                  items={networkView.pageLinkedSlow}
                  emptyText="No page-linked slow loads found."
                  tone="amber"
                />
                <NetworkGroup
                  title="Other network issues"
                  items={networkView.otherFailures}
                  emptyText="No other network issues found."
                  tone="slate"
                />
                {networkView.hiddenInfo.length ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                    <div className="text-sm font-semibold text-slate-900">
                      Hidden slow internal API calls
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      These succeeded with 200, but were slower than the threshold. They are usually data traffic, not page failures.
                    </div>
                    <div className="mt-3 max-h-[220px] overflow-y-auto pr-1">
                      <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600">
                          <tr className="border-b">
                            <th className="py-2 pr-3">Browser</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2 pr-3">Ms</th>
                            <th className="py-2 pr-3">URL</th>
                          </tr>
                        </thead>
                        <tbody>
                          {networkView.hiddenInfo.map((n) => (
                            <tr key={n.id} className="border-b last:border-b-0 align-top">
                              <td className="py-2 pr-3 text-xs text-slate-700">{n.browser}</td>
                              <td className="py-2 pr-3 text-xs text-slate-700">{n.status ?? "-"}</td>
                              <td className="py-2 pr-3 text-xs text-slate-700">
                                {typeof n.durationMs === "number" ? n.durationMs : "-"}
                              </td>
                              <td className="py-2 pr-3">
                                <div className="max-w-[520px] break-words text-xs text-slate-900">
                                  {n.url}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            </SectionCard>
          ) : null}

          {tab === "console" ? (
            <SectionCard
              title="Console errors"
              description="JavaScript errors captured while loading and rendering the page. Noise is shown separately."
            >
              <div className="space-y-4">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Real errors
                  </div>
                  {consoleView.realIssues.length ? (
                    <ul className="space-y-2">
                      {consoleView.realIssues.map((e) => (
                        <li key={e.id} className="rounded-xl border bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
                            <span>{e.browser}</span>
                            <span>•</span>
                            <span>{e.type}</span>
                          </div>
                          <div className="mt-1 whitespace-pre-wrap text-sm text-slate-900">
                            {e.message}
                          </div>
                          {e.url ? (
                            <div className="mt-1 text-xs text-slate-500">{e.url}</div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-sm text-slate-600">No real console errors found.</div>
                  )}
                </div>

                {consoleView.noise.length ? (
                  <div>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
                      Console noise
                    </div>
                    <ul className="space-y-2">
                      {consoleView.noise.map((e) => (
                        <li key={e.id} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-amber-800">
                            <span>{e.browser}</span>
                            <span>•</span>
                            <span>{e.type}</span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.15em]">
                              {e.noise}
                            </span>
                          </div>
                          <div className="mt-1 whitespace-pre-wrap text-sm text-amber-950">
                            {e.message}
                          </div>
                          {e.url ? (
                            <div className="mt-1 text-xs text-amber-700">{e.url}</div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </SectionCard>
          ) : null}

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
