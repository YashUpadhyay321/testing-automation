import { useMemo, useState } from "react";
import SectionCard from "../components/SectionCard";
import Loader from "../components/Loader";
import Tabs from "../components/Tabs";
import {
  getAudit,
  getAuditSuite,
  runAccessibilityAudit,
  runAuditSuite,
  runPerformanceAudit,
  runSeoAudit,
} from "../services/api";
import { isProbablyHttpUrl, normalizeHttpUrl } from "../utils/normalizeUrl";

function scorePct(score01) {
  if (typeof score01 !== "number" || Number.isNaN(score01)) return "-";
  return Math.round(score01 * 100);
}

function levelBadge(level) {
  const l = String(level || "").toLowerCase();
  if (l === "error" || l === "critical") return "wtp-badge-danger";
  if (l === "warning") return "wtp-badge-warning";
  if (l === "info") return "wtp-badge-muted";
  return "wtp-badge-muted";
}

function scoreColorClasses(score) {
  const value = typeof score === "number" ? Math.round(score * 100) : null;
  if (value == null) return { ring: "ring-slate-200", text: "text-slate-500", glow: "bg-slate-100" };
  if (value >= 90) return { ring: "ring-emerald-300", text: "text-emerald-700", glow: "bg-emerald-50" };
  if (value >= 50) return { ring: "ring-amber-300", text: "text-amber-700", glow: "bg-amber-50" };
  return { ring: "ring-rose-300", text: "text-rose-700", glow: "bg-rose-50" };
}

function friendlyError(message, auditLabel) {
  const text = String(message || "");
  if (!text) return `We could not run ${auditLabel} right now. Please try again.`;
  if (text.toLowerCase().includes("internal server error")) {
    return `${auditLabel} failed on server side. Please retry in a few seconds.`;
  }
  if (text.toLowerCase().includes("timeout")) {
    return `${auditLabel} is taking too long. Try once more or use a lighter page URL.`;
  }
  return text;
}

function formatMetricValue(key, value) {
  if (value == null || value === "" || Number.isNaN(value)) return "-";
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "-";

  if (key === "CLS") return num.toFixed(3);
  if (String(key).endsWith("_s")) return num.toFixed(3);
  if (String(key).endsWith("_ms")) return Math.round(num).toString();

  if (Math.abs(num) >= 1000) return Math.round(num).toLocaleString();
  if (Number.isInteger(num)) return num.toString();
  return num.toFixed(2);
}

export default function PageInsights() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [tab, setTab] = useState("performance"); // performance | seo | accessibility

  const [perf, setPerf] = useState(null);
  const [perfLoading, setPerfLoading] = useState(false);
  const [perfError, setPerfError] = useState("");

  const [seo, setSeo] = useState(null);
  const [seoLoading, setSeoLoading] = useState(false);
  const [seoError, setSeoError] = useState("");

  const [a11y, setA11y] = useState(null);
  const [a11yLoading, setA11yLoading] = useState(false);
  const [a11yError, setA11yError] = useState("");

  const kpis = useMemo(() => {
    return [
      { label: "Performance", value: perf ? scorePct(perf.score) : "-", note: "Lighthouse" },
      { label: "SEO", value: seo ? scorePct(seo.score) : "-", note: "Meta + links" },
      { label: "Accessibility", value: a11y ? scorePct(a11y.score) : "-", note: "axe-core" },
    ];
  }, [perf, seo, a11y]);

  async function runPerformance() {
    setPerfError("");
    setPerfLoading(true);
    try {
      const run = await runPerformanceAudit({ name: name.trim(), url: normalizeHttpUrl(url) });
      const full = await getAudit(run.id);
      setPerf(full);
      setTab("performance");
    } catch (e) {
      setPerfError(e?.response?.data?.message || e?.message || "Failed to run performance audit");
    } finally {
      setPerfLoading(false);
    }
  }

  async function runSeo() {
    setSeoError("");
    setSeoLoading(true);
    try {
      const run = await runSeoAudit({ name: name.trim(), url: normalizeHttpUrl(url) });
      const full = await getAudit(run.id);
      setSeo(full);
      setTab("seo");
    } catch (e) {
      setSeoError(e?.response?.data?.message || e?.message || "Failed to run SEO checks");
    } finally {
      setSeoLoading(false);
    }
  }

  async function runAccessibility() {
    setA11yError("");
    setA11yLoading(true);
    try {
      const run = await runAccessibilityAudit({ name: name.trim(), url: normalizeHttpUrl(url) });
      const full = await getAudit(run.id);
      setA11y(full);
      setTab("accessibility");
    } catch (e) {
      setA11yError(e?.response?.data?.message || e?.message || "Failed to run accessibility scan");
    } finally {
      setA11yLoading(false);
    }
  }

  async function runAll() {
    if (!urlOk() || busy) return;
    setPerfError("");
    setSeoError("");
    setA11yError("");
    setPerfLoading(true);
    setSeoLoading(true);
    setA11yLoading(true);
    try {
      const suite = await runAuditSuite({ name: name.trim(), url: normalizeHttpUrl(url) });
      const fullSuite = await getAuditSuite(suite.id);
      setPerf(fullSuite?.audits?.performance || null);
      setSeo(fullSuite?.audits?.seo || null);
      setA11y(fullSuite?.audits?.accessibility || null);
      setTab("performance");
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Failed to run full analysis";
      setPerfError(msg);
      setSeoError(msg);
      setA11yError(msg);
    } finally {
      setPerfLoading(false);
      setSeoLoading(false);
      setA11yLoading(false);
    }
  }

  function urlOk() {
    return isProbablyHttpUrl(url);
  }

  const busy = perfLoading || seoLoading || a11yLoading;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 lg:h-full lg:overflow-hidden">
      <SectionCard>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-semibold text-slate-900">Report Name</label>
            <input
              className="wtp-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Homepage insights"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-900">Website URL</label>
            <input
              className="wtp-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => {
                if (url.trim()) setUrl(normalizeHttpUrl(url));
              }}
              placeholder="https://example.com"
            />
            <p className="mt-1 text-xs text-slate-500">
              Tip: you can paste <span className="font-medium">example.com</span> — we’ll add{" "}
              <span className="font-medium">https://</span> automatically.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="wtp-btn-primary" type="button" disabled={!urlOk() || busy} onClick={runAll}>
            {busy ? <Loader /> : null} Run Full Analysis
          </button>
          <button className="wtp-btn-primary" type="button" disabled={!urlOk() || busy} onClick={runPerformance}>
            {perfLoading ? <Loader /> : null} Run Performance
          </button>
          <button className="wtp-btn-primary" type="button" disabled={!urlOk() || busy} onClick={runSeo}>
            {seoLoading ? <Loader /> : null} Run SEO
          </button>
          <button className="wtp-btn-primary" type="button" disabled={!urlOk() || busy} onClick={runAccessibility}>
            {a11yLoading ? <Loader /> : null} Run Accessibility
          </button>
        </div>
      </SectionCard>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
        <div className="grid gap-4 sm:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="wtp-card-soft p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-500">{k.label}</div>
                <div className="mt-1 text-xs text-slate-500">{k.note}</div>
              </div>
              <div
                className={[
                  "grid h-14 w-14 place-items-center rounded-full ring-4",
                  scoreColorClasses(
                    k.label === "Performance" ? perf?.score : k.label === "SEO" ? seo?.score : a11y?.score
                  ).ring,
                  scoreColorClasses(
                    k.label === "Performance" ? perf?.score : k.label === "SEO" ? seo?.score : a11y?.score
                  ).glow,
                ].join(" ")}
              >
                <span
                  className={[
                    "text-sm font-bold",
                    scoreColorClasses(
                      k.label === "Performance" ? perf?.score : k.label === "SEO" ? seo?.score : a11y?.score
                    ).text,
                  ].join(" ")}
                >
                  {k.value}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

        <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Overall status:</span>{" "}
          {busy ? "Running audits..." : "Ready"}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Last Performance:</span>{" "}
          {perf?.createdAt ? new Date(perf.createdAt).toLocaleString() : "-"}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Last Accessibility:</span>{" "}
          {a11y?.createdAt ? new Date(a11y.createdAt).toLocaleString() : "-"}
        </div>
      </div>

        <div className="wtp-card p-4">
          <Tabs
            activeKey={tab}
            onChange={setTab}
            tabs={[
              { key: "performance", label: "Performance" },
              { key: "seo", label: "SEO" },
              { key: "accessibility", label: "Accessibility" },
            ]}
          />
        </div>

        {tab === "performance" ? (
          <SectionCard title="Performance" description="Lighthouse performance score and metrics.">
          {perfError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {friendlyError(perfError, "Performance audit")}
            </div>
          ) : perf ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-5">
                {[
                  { k: "FCP_s", label: "FCP (s)" },
                  { k: "LCP_s", label: "LCP (s)" },
                  { k: "CLS", label: "CLS" },
                  { k: "INP_ms", label: "INP (ms)" },
                  { k: "TBT_ms", label: "TBT (ms)" },
                ].map((m) => (
                  <div key={m.k} className="wtp-card-soft p-4">
                    <div className="text-xs font-semibold text-slate-500">{m.label}</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {formatMetricValue(m.k, perf.summary?.metrics?.[m.k])}
                    </div>
                  </div>
                ))}
              </div>

              {perf.raw?.slowResources?.length ? (
                <div className="overflow-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="text-xs text-slate-600">
                      <tr className="border-b">
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Ms</th>
                        <th className="py-2 pr-3">URL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {perf.raw.slowResources.slice(0, 25).map((r) => (
                        <tr key={r.url} className="border-b last:border-b-0 align-top">
                          <td className="py-2 pr-3 text-xs text-slate-700">{r.resourceType || "-"}</td>
                          <td className="py-2 pr-3 text-xs text-slate-700">{r.statusCode ?? "-"}</td>
                          <td className="py-2 pr-3 text-xs text-slate-700">{r.durationMs ?? "-"}</td>
                          <td className="py-2 pr-3">
                            <div className="max-w-[560px] truncate text-xs text-slate-900">{r.url}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-sm text-slate-600">Run Performance audit to see slow resources.</div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
              <div className="text-sm font-semibold text-slate-900">No performance report yet</div>
              <div className="mt-1 text-sm text-slate-600">
                Enter a URL above and click <span className="font-medium">Run Performance</span> or{" "}
                <span className="font-medium">Run Full Analysis</span> to generate this section.
              </div>
            </div>
          )}
          </SectionCard>
        ) : null}

        {tab === "seo" ? (
          <SectionCard title="SEO" description="Meta tags, headings, canonical, broken links, and headers.">
          {seoError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {friendlyError(seoError, "SEO audit")}
            </div>
          ) : seo ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Score</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{scorePct(seo.score)}</div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Errors</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{seo.summary?.counts?.error ?? 0}</div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Warnings</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{seo.summary?.counts?.warning ?? 0}</div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Info</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{seo.summary?.counts?.info ?? 0}</div>
                </div>
              </div>

              <ul className="space-y-2">
                {(seo.raw?.checks || []).slice(0, 30).map((c) => (
                  <li key={c.id} className="rounded-xl border bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{c.title}</div>
                        <div className="mt-1 text-sm text-slate-600">{c.detail}</div>
                      </div>
                      <span className={levelBadge(c.level)}>{c.level}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
              <div className="text-sm font-semibold text-slate-900">No SEO report yet</div>
              <div className="mt-1 text-sm text-slate-600">
                Run SEO checks to see metadata, headings, links, and indexing-related issues.
              </div>
            </div>
          )}
          </SectionCard>
        ) : null}

        {tab === "accessibility" ? (
          <SectionCard title="Accessibility" description="axe-core violations and severity.">
          {a11yError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {friendlyError(a11yError, "Accessibility audit")}
            </div>
          ) : a11y ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Score</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{scorePct(a11y.score)}</div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Violations</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">
                    {a11y.summary?.counts?.violations ?? (a11y.raw?.violations?.length || 0)}
                  </div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Critical</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{a11y.summary?.counts?.critical ?? 0}</div>
                </div>
                <div className="wtp-kpi">
                  <div className="text-xs font-semibold text-slate-500">Warnings</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900">{a11y.summary?.counts?.warning ?? 0}</div>
                </div>
              </div>

              <ul className="space-y-2">
                {(a11y.raw?.violations || []).slice(0, 25).map((v) => (
                  <li key={v.id} className="rounded-xl border bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{v.help || v.ruleId}</div>
                        <div className="mt-1 text-sm text-slate-600">{v.description}</div>
                        {v.helpUrl ? (
                          <a className="wtp-link mt-2 inline-block" href={v.helpUrl} target="_blank" rel="noreferrer">
                            Learn more
                          </a>
                        ) : null}
                      </div>
                      <span className={levelBadge(v.severity)}>{v.severity}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
              <div className="text-sm font-semibold text-slate-900">No accessibility report yet</div>
              <div className="mt-1 text-sm text-slate-600">
                Run Accessibility to scan common WCAG issues (labels, contrast, ARIA, semantics).
              </div>
            </div>
          )}
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
