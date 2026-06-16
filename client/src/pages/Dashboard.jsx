import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";

import { getHistory } from "../services/api";
import { getTestHistory } from "../utils/testHistory";
import { runTemplates } from "../utils/runTemplates";
import { addSavedTemplate, getSavedTemplates, removeSavedTemplate } from "../utils/savedTemplates";

const browserOptions = [
  { key: "chromium", label: "Chromium" },
  { key: "firefox", label: "Firefox" },
  { key: "webkit", label: "Safari (WebKit)" },
];

const viewportOptions = [
  { key: "mobile", label: "Mobile" },
  { key: "tablet", label: "Tablet" },
  { key: "desktop", label: "Desktop" },
  { key: "iphone-14", label: "iPhone 14" },
  { key: "iphone-14-pro-max", label: "iPhone 14 Pro Max" },
  { key: "pixel-7", label: "Pixel 7" },
  { key: "galaxy-s22", label: "Galaxy S22" },
  { key: "ipad-10", label: "iPad (10th gen)" },
];

const templateId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `template-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function formatDate(value) {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString();
}

function statusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "completed") return "bg-emerald-50 text-emerald-700 ring-emerald-100";
  if (value === "failed") return "bg-rose-50 text-rose-700 ring-rose-100";
  if (value === "running") return "bg-amber-50 text-amber-700 ring-amber-100";
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

function FeatureCard({ title, label, accent, subtitle, icon, bullets, buttonLabel, to }) {
  return (
    <div
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border-2 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-1 hover:scale-[1.02] hover:shadow-xl ${accent.border}`}
    >
      <div className={`pointer-events-none absolute -right-12 -bottom-16 h-44 w-44 rounded-full ${accent.glow}`} />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#66758f]">{label}</div>
          <div className="mt-2 text-[32px] font-semibold leading-tight tracking-tight text-[#111d36]">{title}</div>
          <div className={`mt-2 text-[13px] font-medium ${accent.subtitle}`}>{subtitle}</div>
        </div>
        <div className={`grid h-12 w-12 place-items-center rounded-xl ${accent.iconBg} shadow-sm`}>{icon}</div>
      </div>

      <div className="mt-3 text-[14px] leading-6 text-[#4f5f79]">{bullets.description}</div>

      <div className="mt-4 border-t border-[#e4e9f3] pt-3">
        <ul className="space-y-2">
          {bullets.items.map((item) => (
            <li key={item} className="flex items-start gap-2 text-[14px] text-[#2f3f5b]">
              <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${accent.badgeBg} text-white`}>
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5l3.2 3.2L16 5.9" />
                </svg>
              </span>
              <span className="leading-6">{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto pt-4">
        <Link
          to={to}
          className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] px-5 py-[11px] text-[14px] font-semibold text-white shadow-sm transition hover:shadow-md"
          style={{ background: accent.button }}
        >
          {buttonLabel} <span className="opacity-95">{`\u2192`}</span>
        </Link>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [recentRuns, setRecentRuns] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [templateDraft, setTemplateDraft] = useState({
    name: "",
    description: "",
    browsers: [],
    viewports: [],
  });
  const [templateCustomVp, setTemplateCustomVp] = useState({ label: "", width: "", height: "" });
  const [templateCustomViewports, setTemplateCustomViewports] = useState([]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setRecentLoading(true);
        const history = await getHistory(6);
        if (!alive) return;
        setRecentRuns(history.items || []);
      } catch {
        if (!alive) return;
        setRecentRuns(getTestHistory().slice(0, 6));
      } finally {
        if (alive) setRecentLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setSavedTemplates(getSavedTemplates());
  }, []);

  function toggleTemplateOption(section, key) {
    setTemplateDraft((prev) => {
      const current = prev[section];
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      return { ...prev, [section]: next };
    });
  }

  function resetTemplateDraft() {
    setTemplateDraft({
      name: "",
      description: "",
      browsers: [],
      viewports: [],
    });
    setTemplateCustomVp({ label: "", width: "", height: "" });
    setTemplateCustomViewports([]);
    setTemplateError("");
  }

  function openTemplateModal() {
    resetTemplateDraft();
    setTemplateModalOpen(true);
  }

  function closeTemplateModal() {
    setTemplateModalOpen(false);
    setTemplateError("");
  }

  function createTemplate() {
    const name = templateDraft.name.trim();
    const description = templateDraft.description.trim();

    if (!name) {
      setTemplateError("Template name is required.");
      return;
    }

    if (!templateDraft.browsers.length || (!templateDraft.viewports.length && !templateCustomViewports.length)) {
      setTemplateError("Pick at least one browser and one viewport.");
      return;
    }

    const next = addSavedTemplate({
      id: templateId(),
      name,
      description: description || "Custom browser and viewport setup.",
      browsers: templateDraft.browsers,
      viewports: templateDraft.viewports,
      customViewports: templateCustomViewports,
      advanced: {
        fullPage: true,
        blockThirdPartyResources: false,
        slowMs: 2_000,
      },
      isCustom: true,
      createdAt: new Date().toISOString(),
    });

    setSavedTemplates(next);
    setTemplateModalOpen(false);
  }

  function deleteTemplate(id) {
    const next = removeSavedTemplate(id);
    setSavedTemplates(next);
  }

  function addCustomTemplateViewport() {
    const width = Number(templateCustomVp.width);
    const height = Number(templateCustomVp.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    if (width < 20 || height < 20) return;
    if (width > 4000 || height > 4000) return;

    const label = (templateCustomVp.label || `Custom ${width} x ${height}`).trim();
    setTemplateCustomViewports((prev) => [
      ...prev,
      { label, width: Math.round(width), height: Math.round(height) },
    ]);
    setTemplateCustomVp({ label: "", width: "", height: "" });
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h2>
          <p className="mt-1 text-sm text-slate-600">Choose a report type to continue.</p>
        </div>
      </div>

      {templateModalOpen
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
              <button
                type="button"
                className="absolute inset-0 bg-slate-900/55"
                aria-label="Close template builder"
                onClick={closeTemplateModal}
              />

              <div className="relative z-10 flex w-full max-w-4xl max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Create your own template</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Save a reusable test setup with browsers and viewports you pick often.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="wtp-btn-ghost px-3 py-1.5"
                    onClick={closeTemplateModal}
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
                {templateError ? (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {templateError}
                  </div>
                ) : null}

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-semibold text-slate-900">Template details</div>
                    <div className="mt-3 space-y-3">
                      <div>
                        <label className="text-xs font-semibold text-slate-700">Template name</label>
                        <input
                          className="wtp-input"
                          value={templateDraft.name}
                          onChange={(e) => setTemplateDraft((prev) => ({ ...prev, name: e.target.value }))}
                          placeholder="e.g. Weekly desktop audit"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700">Description</label>
                        <textarea
                          className="wtp-input min-h-24 resize-y"
                          value={templateDraft.description}
                          onChange={(e) => setTemplateDraft((prev) => ({ ...prev, description: e.target.value }))}
                          placeholder="Short note about when to use this template"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-semibold text-slate-900">Browsers</div>
                    <div className="mt-3 grid gap-2">
                      {browserOptions.map((browser) => {
                        const active = templateDraft.browsers.includes(browser.key);
                        return (
                          <button
                            key={browser.key}
                            type="button"
                            onClick={() => toggleTemplateOption("browsers", browser.key)}
                            className={[
                              "flex items-center justify-between rounded-xl border px-3 py-2 text-left transition",
                              active ? "border-indigo-200 bg-indigo-50" : "border-slate-200 bg-white hover:bg-slate-50",
                            ].join(" ")}
                          >
                            <span className="text-sm font-semibold text-slate-900">{browser.label}</span>
                            <span
                              className={[
                                "inline-flex h-5 w-5 items-center justify-center rounded-full border",
                                active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-transparent",
                              ].join(" ")}
                            >
                              ✓
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Custom viewport</div>
                      <div className="text-xs text-slate-600">Add one or more custom sizes to this template.</div>
                    </div>
                    <button type="button" className="wtp-btn-ghost px-3 py-2" onClick={addCustomTemplateViewport}>
                      Add
                    </button>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Label</label>
                      <input
                        className="wtp-input"
                        placeholder="e.g. 1080p desktop"
                        value={templateCustomVp.label}
                        onChange={(e) => setTemplateCustomVp((prev) => ({ ...prev, label: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Width</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={20}
                        placeholder="1440"
                        value={templateCustomVp.width}
                        onChange={(e) => setTemplateCustomVp((prev) => ({ ...prev, width: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Height</label>
                      <input
                        className="wtp-input"
                        type="number"
                        min={20}
                        placeholder="900"
                        value={templateCustomVp.height}
                        onChange={(e) => setTemplateCustomVp((prev) => ({ ...prev, height: e.target.value }))}
                      />
                    </div>
                  </div>

                  {templateCustomViewports.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {templateCustomViewports.map((viewport, index) => (
                        <span
                          key={`${viewport.label}:${viewport.width}:${viewport.height}:${index}`}
                          className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                        >
                          {viewport.label} ({viewport.width} x {viewport.height})
                          <button
                            type="button"
                            className="text-slate-500 hover:text-slate-700"
                            onClick={() =>
                              setTemplateCustomViewports((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
                            }
                            aria-label="Remove custom viewport"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Viewports</div>
                      <div className="text-xs text-slate-600">Pick the sizes this template should run.</div>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      Selected: {templateDraft.viewports.length}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {viewportOptions.map((viewport) => {
                      const active = templateDraft.viewports.includes(viewport.key);
                      return (
                        <button
                          key={viewport.key}
                          type="button"
                          onClick={() => toggleTemplateOption("viewports", viewport.key)}
                          className={[
                            "flex items-center justify-between rounded-xl border px-3 py-2 text-left transition",
                            active ? "border-indigo-200 bg-indigo-50" : "border-slate-200 bg-white hover:bg-slate-50",
                          ].join(" ")}
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{viewport.label}</div>
                            <div className="text-[11px] text-slate-600">{viewport.key.replace(/-/g, " ")}</div>
                          </div>
                          <span
                            className={[
                              "inline-flex h-5 w-5 items-center justify-center rounded-full border",
                              active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-transparent",
                            ].join(" ")}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                </div>

                <div className="mt-5 flex items-center justify-end gap-2">
                  <button type="button" className="wtp-btn-ghost px-4 py-2" onClick={closeTemplateModal}>
                    Cancel
                  </button>
                  <button type="button" className="wtp-btn-primary px-4 py-2" onClick={createTemplate}>
                    Save template
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <FeatureCard
          title="Test Reports"
          label="TESTS"
          accent={{
            border: "border-[#cfc6ff]",
            glow: "bg-[radial-gradient(circle,_rgba(130,102,255,0.18)_0%,_rgba(255,255,255,0)_70%)]",
            subtitle: "text-[#5347e6]",
            iconBg: "bg-[#f1edff]",
            badgeBg: "bg-[#5b49f6]",
            button: "linear-gradient(90deg, #5b49f6 0%, #5b5be9 100%)",
          }}
          icon={
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#5948e8]" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h10M7 11h10M7 15h6" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
            </svg>
          }
          bullets={{
            description: "Browse test runs, open results and manage your history.",
            items: ["View test history", "Access previous results"],
          }}
          buttonLabel="Open history"
          to="/test-report"
        />

        <FeatureCard
          title="Page Insights"
          label="PAGE INSIGHTS"
          accent={{
            border: "border-[#89b5ff]",
            glow: "bg-[radial-gradient(circle,_rgba(47,123,255,0.16)_0%,_rgba(255,255,255,0)_70%)] opacity-0 group-hover:opacity-100",
            subtitle: "text-[#2f7bff]",
            iconBg: "bg-[#e9f2ff]",
            badgeBg: "bg-[#2f7bff]",
            button: "linear-gradient(90deg, #1f7bf8 0%, #3071f5 100%)",
          }}
          icon={
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#2f7bff]" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 17V9m4 8V6m4 11v-4m4 4V11" />
            </svg>
          }
          bullets={{
            description: "Saved full audits (Performance + SEO + Accessibility).",
            items: ["Full report", "Tabbed view", "Saved history"],
          }}
          buttonLabel="Open reports"
          to="/page-insights-reports"
        />

        <FeatureCard
          title="Design Validation"
          label="DESIGN VALIDATION"
          accent={{
            border: "border-[#bfe8cf]",
            glow: "bg-[radial-gradient(circle,_rgba(57,190,115,0.16)_0%,_rgba(255,255,255,0)_70%)]",
            subtitle: "text-[#1f9f66]",
            iconBg: "bg-[#eaf9f0]",
            badgeBg: "bg-[#39be73]",
            button: "linear-gradient(90deg, #39be73 0%, #46c27d 100%)",
          }}
          icon={
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#22a863]" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h10M4 17h16" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M18 5v14" />
            </svg>
          }
          bullets={{
            description: "Compare screenshots to design (Upload/Figma) and review diffs.",
            items: ["Upload or paste design", "Compare and review diffs"],
          }}
          buttonLabel="Open reports"
          to="/design-reports"
        />
      </div>

      <div className="mb-6 grid gap-5 xl:grid-cols-2">
        <section className="relative flex h-[440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/60 p-5 shadow-sm">
          <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-indigo-100/40 blur-3xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 17V9m4 8V6m4 11v-4m4 4V11" />
                </svg>
              </div>
              <div>
              <div className="text-sm font-semibold uppercase tracking-[0.08em] text-slate-500">Activity feed</div>
              <div className="mt-2 text-lg font-semibold text-slate-900">What ran recently</div>
            </div>
            </div>
            <Link to="/test-report" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
              View all
            </Link>
          </div>

          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
            {recentLoading ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-sm text-slate-600 shadow-sm">
                Loading recent runs...
              </div>
            ) : recentRuns.length ? (
              <div className="space-y-3">
                {recentRuns.map((run) => (
                  <Link
                    key={run.id}
                    to={`/results/${run.id}`}
                    className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm ring-1 ring-inset ring-slate-100 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{run.name || "Website test"}</div>
                      <div className="mt-1 truncate text-xs text-slate-500">{run.url}</div>
                      <div className="mt-1 text-[11px] text-slate-500">{formatDate(run.createdAt)}</div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusTone(run.status)}`}>
                        {run.status || "queued"}
                      </span>
                      <span className="text-[11px] text-slate-500">Open result</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-4 text-sm text-slate-600 shadow-sm">
                No recent runs yet. Start a test and it will appear here.
              </div>
            )}
          </div>
        </section>

        <section className="relative flex h-[440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/60 p-5 shadow-sm">
          <div className="pointer-events-none absolute -left-10 -top-10 h-28 w-28 rounded-full bg-sky-100/40 blur-3xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-100">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h10M7 11h10M7 15h6" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                </svg>
              </div>
              <div>
              <div className="text-sm font-semibold uppercase tracking-[0.08em] text-slate-500">Saved templates</div>
              <div className="mt-2 text-lg font-semibold text-slate-900">Common test setups</div>
            </div>
            </div>
            <button type="button" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700" onClick={openTemplateModal}>
              Create own
            </button>
          </div>

          <div className="mt-4 min-h-0 flex-1 overflow-y-scroll pr-1">
          {savedTemplates.length ? (
            <div className="mt-4">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Your templates</div>
              <div className="mt-3 space-y-3">
                {savedTemplates.map((template) => (
                  <div key={template.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm ring-1 ring-inset ring-slate-100 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{template.name}</div>
                        <div className="mt-1 text-xs leading-5 text-slate-600">{template.description}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          to="/new-test"
                          state={{ template }}
                          className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50"
                        >
                          Use
                        </Link>
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => deleteTemplate(template.id)}
                          aria-label={`Delete template ${template.name}`}
                          title="Delete template"
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-100">
                        Browsers: {template.browsers.join(", ")}
                      </span>
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100">
                      Viewports: {template.viewports.join(", ")}
                    </span>
                    {Array.isArray(template.customViewports) && template.customViewports.length ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">
                        Custom: {template.customViewports.length}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
              </div>
            </div>
          ) : null}

          <div className="mt-4 space-y-3">
            {runTemplates.map((template) => (
              <div key={template.id} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 shadow-sm ring-1 ring-inset ring-slate-100 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{template.name}</div>
                    <div className="mt-1 text-xs leading-5 text-slate-600">{template.description}</div>
                  </div>
                  <Link
                    to="/new-test"
                    state={{ template }}
                    className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50"
                  >
                    Use
                  </Link>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-100">
                    Browsers: {template.browsers.join(", ")}
                  </span>
                  <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100">
                    Viewports: {template.viewports.join(", ")}
                  </span>
                  {Array.isArray(template.customViewports) && template.customViewports.length ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">
                      Custom: {template.customViewports.length}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          </div>
        </section>
      </div>
    </div>
  );
}

