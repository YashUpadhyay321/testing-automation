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
  const [shareState, setShareState] = useState("idle"); // idle | working | copied | shared | error

  const githubRepo = import.meta.env.VITE_GITHUB_REPO; // e.g. "YashUpadhyay321/testing-tool"

  function issueTemplate() {
    const lines = [
      `URL: ${test?.url || "-"}`,
      `Run ID: ${id}`,
      "",
      "## Summary",
      `- Screenshots: ${test?.screenshots?.length || 0}`,
      `- Network issues: ${test?.networkIssues?.length || 0}`,
      `- Console errors: ${test?.consoleErrors?.length || 0}`,
      "",
      "## Notes",
      "- Add repro steps / expected vs actual.",
    ];
    return lines.join("\n");
  }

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
      <div className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
        <Loader />
        Loading results...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Results</h2>
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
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
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Results</h2>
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Results
          </div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {test.name || "Website test"}
          </div>
          <div className="mt-1 max-w-[72ch] truncate text-sm text-slate-600">
            {test.url}
          </div>
        </div>
        <div className="flex items-center gap-2">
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

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          {test.status === "failed" && test.errorMessage ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 shadow-sm">
              <div className="font-semibold">Run failed</div>
              <div className="mt-1 whitespace-pre-wrap">{test.errorMessage}</div>
            </div>
          ) : null}
          <div className="wtp-card-soft p-4 sm:p-6">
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
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Screenshots</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {test.screenshots?.length || 0}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Network issues</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {test.networkIssues?.length || 0}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Console errors</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {test.consoleErrors?.length || 0}
                </div>
              </div>
              <div className="wtp-kpi">
                <div className="text-xs font-semibold text-slate-500">Duration</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {formatDurationMs(test.createdAt, test.finishedAt) || "â€”"}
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
            title="Insights"
            description="Quick recommendations from this run."
            right={
              (() => {
                const { risk } = buildInsights(test);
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
            {(() => {
              const { items } = buildInsights(test);
              return (
                <ul className="space-y-2">
                  {items.slice(0, 4).map((it) => (
                    <li key={it.title} className="rounded-xl border bg-white p-3">
                      <div className="text-sm font-semibold text-slate-900">
                        {it.title}
                      </div>
                      <div className="mt-1 text-sm text-slate-600">{it.detail}</div>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </SectionCard>

          <SectionCard
            title="Bug fixes / notes"
            description="Add your own fix points and notes for this run (saved locally in your browser)."
          >
            <div className="space-y-4">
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
                      id: crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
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
                    <li key={f.id} className="flex items-start justify-between gap-3 rounded-xl border bg-white p-3">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={Boolean(f.done)}
                          onChange={() =>
                            setFixes((prev) =>
                              (prev || []).map((x) => (x.id === f.id ? { ...x, done: !x.done } : x))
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
                        onClick={() => setFixes((prev) => (prev || []).filter((x) => x.id !== f.id))}
                        title="Remove"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-slate-600">No fixes added yet.</div>
              )}

              <div>
                <div className="text-xs font-semibold text-slate-500">Notes</div>
                <textarea
                  className="mt-2 min-h-[120px] w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none ring-indigo-600/20 focus:ring-2"
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="Add repro steps, expected vs actual, references, etc."
                />
              </div>
            </div>
          </SectionCard>
        </aside>

        <div className="lg:col-span-8">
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
                    count: test.networkIssues?.length || 0,
                  },
                  {
                    key: "console",
                    label: "Console",
                    count: test.consoleErrors?.length || 0,
                  },
                ]}
              />
            </div>

            <div className="max-h-[calc(100vh-16rem)] overflow-y-auto overscroll-contain p-4 sm:p-6">

          {tab === "screenshots" ? (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">Screenshots</div>
                <div className="mt-1 text-xs text-slate-600">
                  Click any image to open it full-size. Use ?/â†’ to navigate.
                </div>
              </div>
              <ScreenshotGrid screenshots={test.screenshots} />
            </div>
          ) : null}

          {tab === "network" ? (
            <SectionCard
              title="Network issues"
              description="Failed requests, HTTP errors (4xx/5xx), and slow responses."
            >
              {test.networkIssues?.length ? (
                <div className="overflow-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="text-xs text-slate-600">
                      <tr className="border-b">
                        <th className="py-2 pr-3">Browser</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Ms</th>
                        <th className="py-2 pr-3">URL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {test.networkIssues.slice(0, 50).map((n) => (
                        <tr key={n.id} className="border-b last:border-b-0 align-top">
                          <td className="py-2 pr-3 text-xs text-slate-700">
                            {n.browser}
                          </td>
                          <td className="py-2 pr-3">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              {n.category}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-xs text-slate-700">
                            {n.status ?? "-"}
                          </td>
                          <td className="py-2 pr-3 text-xs text-slate-700">
                            {typeof n.durationMs === "number" ? n.durationMs : "-"}
                          </td>
                          <td className="py-2 pr-3">
                            <div className="max-w-[520px] truncate text-xs text-slate-900">
                              {n.url}
                            </div>
                            {n.failure ? (
                              <div className="mt-1 max-w-[520px] truncate text-xs text-slate-500">
                                {n.failure}
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {test.networkIssues.length > 50 ? (
                    <div className="mt-2 text-xs text-slate-500">
                      Showing first 50 issues.
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="text-sm text-slate-600">No network issues found.</div>
              )}
            </SectionCard>
          ) : null}

          {tab === "console" ? (
            <SectionCard
              title="Console errors"
              description="JavaScript errors captured while loading and rendering the page."
            >
              {test.consoleErrors?.length ? (
                <ul className="space-y-2">
                  {test.consoleErrors.map((e) => (
                    <li key={e.id} className="rounded-xl border bg-slate-50 p-3">
                      <div className="text-xs font-medium text-slate-700">
                        {e.browser} {"\u2022"} {e.type}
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
                <div className="text-sm text-slate-600">No console errors found.</div>
              )}
            </SectionCard>
          ) : null}

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
