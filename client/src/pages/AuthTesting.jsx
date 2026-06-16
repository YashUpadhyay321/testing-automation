import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import SectionCard from "../components/SectionCard";
import { health, startAuthTest } from "../services/api";
import { normalizeHttpUrl } from "../utils/normalizeUrl";

const stepMap = {
  form: [
    "Open the login page",
    "Fill the form and submit",
    "Wait for the protected page",
    "Capture the dashboard",
  ],
  google: [
    "Open the login page",
    "Click the Google sign-in path",
    "Wait for the account chooser or redirect",
    "Capture the protected page",
  ],
  manual: [
    "Open a visible browser",
    "Sign in once by hand",
    "Save the authenticated session",
    "Capture the protected page",
  ],
};

const authBrowserOptions = [
  { key: "chromium", label: "Chromium", note: "Chrome-like", tag: "Recommended" },
  { key: "firefox", label: "Firefox", note: "Gecko engine", tag: "Recommended" },
  { key: "webkit", label: "Safari (WebKit)", note: "Safari engine", tag: "Recommended" },
];

const authViewportOptions = [
  { key: "mobile", label: "Mobile", size: "375 x 667", group: "Responsive" },
  { key: "tablet", label: "Tablet", size: "768 x 1024", group: "Responsive" },
  { key: "desktop", label: "Desktop", size: "1440 x 900", group: "Responsive" },
  { key: "iphone-14", label: "iPhone 14", size: "390 x 844", group: "Devices" },
  { key: "iphone-14-pro-max", label: "iPhone 14 Pro Max", size: "430 x 932", group: "Devices" },
  { key: "pixel-7", label: "Pixel 7", size: "412 x 915", group: "Devices" },
  { key: "galaxy-s22", label: "Galaxy S22", size: "360 x 780", group: "Devices" },
  { key: "ipad-10", label: "iPad (10th gen)", size: "820 x 1180", group: "Devices" },
];

const loadingSteps = [
  {
    title: "Preparing auth run",
    detail: "Opening the login flow and applying the selected browsers and viewports.",
  },
  {
    title: "Signing in",
    detail: "Filling or seeding the login session based on the chosen auth mode.",
  },
  {
    title: "Capturing target page",
    detail: "Loading the protected page and taking responsive screenshots.",
  },
  {
    title: "Saving the result",
    detail: "Writing screenshots, issues, and auth metadata to storage.",
  },
];

export default function AuthTesting() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [authMode, setAuthMode] = useState("manual");
  const [apiOk, setApiOk] = useState(null);
  const [reuseSession, setReuseSession] = useState(true);
  const [saveSession, setSaveSession] = useState(true);
  const [activeRuns, setActiveRuns] = useState([]);
  const [loadingStage, setLoadingStage] = useState(0);
  const [showProgressModal, setShowProgressModal] = useState(true);
  const [browsers, setBrowsers] = useState({
    chromium: true,
    firefox: false,
    webkit: false,
  });
  const [viewports, setViewports] = useState({
    mobile: false,
    tablet: false,
    desktop: true,
    "iphone-14": false,
    "iphone-14-pro-max": false,
    "pixel-7": false,
    "galaxy-s22": false,
    "ipad-10": false,
  });
  const [customVp, setCustomVp] = useState({ label: "", width: "", height: "" });
  const [customViewports, setCustomViewports] = useState([]);
  const [form, setForm] = useState({
    name: "",
    loginUrl: "",
    targetUrl: "",
    username: "",
    password: "",
    usernameSelector: "",
    passwordSelector: "",
    submitSelector: "",
    googleButtonSelector: "",
  });

  const steps = useMemo(() => stepMap[authMode] || stepMap.manual, [authMode]);
  const selectedBrowsers = Object.entries(browsers)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const selectedViewports = Object.entries(viewports)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const runCount = useMemo(() => {
    return selectedBrowsers.length * (selectedViewports.length + customViewports.length);
  }, [selectedBrowsers.length, selectedViewports.length, customViewports.length]);
  const pendingRuns = useMemo(
    () => activeRuns.filter((run) => run.status === "starting" || run.status === "running"),
    [activeRuns]
  );

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await health();
        if (alive) setApiOk(true);
      } catch {
        if (alive) setApiOk(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setRunning(true);
    setLoadingStage(0);
    setShowProgressModal(true);
    const clientId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `auth-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const startedAt = new Date().toISOString();
    const label = `${form.name?.trim() || normalizeHttpUrl(form.targetUrl) || "Auth test"} · ${new Date(
      startedAt
    ).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })}`;

    setActiveRuns((prev) => [
      {
        clientId,
        label,
        status: "starting",
        runId: "",
        error: "",
        startedAt,
      },
      ...prev,
    ]);
    try {
      const result = await startAuthTest({
        authMode,
        name: form.name,
        loginUrl: form.loginUrl,
        targetUrl: form.targetUrl,
        username: form.username,
        password: form.password,
        usernameSelector: form.usernameSelector,
        passwordSelector: form.passwordSelector,
        submitSelector: form.submitSelector,
        googleButtonSelector: form.googleButtonSelector,
        reuseSession,
        saveSession,
        options: {
          browsers: selectedBrowsers,
          viewports: [
            ...selectedViewports,
            ...customViewports.map((v) => ({
              label: v.label,
              width: v.width,
              height: v.height,
            })),
          ],
        },
      });
      if (result?.id) {
        setActiveRuns((prev) =>
          prev.map((run) =>
            run.clientId === clientId
              ? { ...run, status: "completed", runId: result.id, error: "", finishedAt: new Date().toISOString() }
              : run
          )
        );
        navigate(`/results/${result.id}`);
      } else {
        setActiveRuns((prev) =>
          prev.map((run) =>
            run.clientId === clientId
              ? { ...run, status: "failed", error: "Test started, but no result id was returned.", finishedAt: new Date().toISOString() }
              : run
          )
        );
        setError("Test started, but no result id was returned.");
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to start authenticated test.";
      setActiveRuns((prev) =>
        prev.map((run) =>
          run.clientId === clientId
            ? { ...run, status: "failed", error: msg, finishedAt: new Date().toISOString() }
            : run
        )
      );
      setError(msg);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (!pendingRuns.length) {
      setLoadingStage(0);
      if (activeRuns.length) setLoadingStage(loadingSteps.length - 1);
      return undefined;
    }

    const timers = loadingSteps.map((_, index) =>
      window.setTimeout(() => {
        setLoadingStage(index);
      }, index * 1200)
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [activeRuns.length, pendingRuns.length]);

  return (
    <div className="w-full space-y-6 pb-10 pt-2">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-indigo-50/60 p-5 shadow-sm">
        <div className="pointer-events-none absolute -right-14 -top-10 h-28 w-28 rounded-full bg-indigo-100/50 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-12 h-24 w-24 rounded-full bg-sky-100/40 blur-3xl" />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-700 ring-1 ring-inset ring-indigo-100">
              Auth Testing
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              Protected flows
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              One clean way to test behind login
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Use manual login for Google-style sites, or switch to normal form login if the app has
              a standard username and password screen. We keep the extra details hidden unless you
              need them.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                form="auth-testing-form"
                type="submit"
                disabled={running}
                className="inline-flex items-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {running ? "Starting..." : "Start Auth Test"}
              </button>
              <div className="text-xs leading-5 text-slate-500">
                The login window uses the selected browsers and viewports above.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm">
              <span
                className={[
                  "h-2.5 w-2.5 rounded-full",
                  apiOk === null ? "bg-slate-300" : apiOk ? "bg-emerald-500" : "bg-red-500",
                ].join(" ")}
              />
              API {apiOk === false ? "offline" : "online"}
            </div>
            <Link
              to="/new-test"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Back to New Test
            </Link>
          </div>
        </div>
      </section>

      <form id="auth-testing-form" onSubmit={onSubmit}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
            <div className="text-xs font-semibold text-slate-500">Selected browsers</div>
            <div className="mt-1 text-xl font-semibold text-slate-900">{selectedBrowsers.length}</div>
            <div className="mt-1 text-[11px] text-slate-500">controls the login run</div>
          </div>
          <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
            <div className="text-xs font-semibold text-slate-500">Selected viewports</div>
            <div className="mt-1 text-xl font-semibold text-slate-900">{selectedViewports.length + customViewports.length}</div>
            <div className="mt-1 text-[11px] text-slate-500">same sizes reused later</div>
          </div>
          <div className="wtp-kpi rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm sm:p-4">
            <div className="text-xs font-semibold text-slate-500">Total auth runs</div>
            <div className="mt-1 text-xl font-semibold text-slate-900">{runCount}</div>
            <div className="mt-1 text-[11px] text-slate-500">
              {selectedBrowsers.length} browsers x {selectedViewports.length + customViewports.length} sizes
            </div>
          </div>
        </div>

        <div className="mt-4 grid w-full gap-4">
          <SectionCard
            title="Login details"
            description="Start simple and only expand when needed."
            className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 shadow-sm p-4 sm:p-6"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Login mode</label>
                <select
                  className="wtp-input bg-white"
                  value={authMode}
                  onChange={(e) => setAuthMode(e.target.value)}
                >
                  <option value="manual">Manual login / save session</option>
                  <option value="form">Normal form login</option>
                  <option value="google">Google OAuth</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Google/SSO mode saves the login session first, then reuses it on the target page.
                  Manual mode is the best choice when Google or SSO keeps changing screens.
                </p>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Login URL</label>
                <input
                  className="wtp-input"
                  value={form.loginUrl}
                  onChange={(e) => setField("loginUrl", e.target.value)}
                  placeholder="https://site.com/login"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Target URL</label>
                <input
                  className="wtp-input"
                  value={form.targetUrl}
                  onChange={(e) => setField("targetUrl", e.target.value)}
                  placeholder="https://site.com/dashboard"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Run name</label>
                <input
                  className="wtp-input"
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                  placeholder="e.g. Compazio auth check"
                />
              </div>
              {authMode !== "manual" ? (
                <>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">Username / email</label>
                    <input
                      className="wtp-input"
                      value={form.username}
                      onChange={(e) => setField("username", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">Password</label>
                    <input
                      type="password"
                      className="wtp-input"
                      value={form.password}
                      onChange={(e) => setField("password", e.target.value)}
                    />
                  </div>
                </>
              ) : null}
            </div>

            {authMode === "google" ? (
              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-700">Google button selector</label>
                <input
                  className="wtp-input"
                  value={form.googleButtonSelector}
                  onChange={(e) => setField("googleButtonSelector", e.target.value)}
                  placeholder='button:has-text("Google")'
                />
              </div>
            ) : authMode === "form" ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Username selector</label>
                  <input
                    className="wtp-input"
                    value={form.usernameSelector}
                    onChange={(e) => setField("usernameSelector", e.target.value)}
                    placeholder='input[type="email"]'
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Password selector</label>
                  <input
                    className="wtp-input"
                    value={form.passwordSelector}
                    onChange={(e) => setField("passwordSelector", e.target.value)}
                    placeholder='input[type="password"]'
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Submit selector</label>
                  <input
                    className="wtp-input"
                    value={form.submitSelector}
                    onChange={(e) => setField("submitSelector", e.target.value)}
                    placeholder="button[type=submit]"
                  />
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-2">
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-violet-600"
                  checked={reuseSession}
                  onChange={(e) => setReuseSession(e.target.checked)}
                />
                <span>
                  <span className="block font-semibold text-slate-900">Reuse saved session</span>
                  <span className="block text-xs text-slate-500">
                    Use the last saved login state for this site.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-violet-600"
                  checked={saveSession}
                  onChange={(e) => setSaveSession(e.target.checked)}
                />
                <span>
                  <span className="block font-semibold text-slate-900">Save session after run</span>
                  <span className="block text-xs text-slate-500">
                    Store the authenticated state for later runs.
                  </span>
                </span>
              </label>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <SectionCard
                title="Browsers"
                description="Choose which browsers to run."
                className="rounded-2xl border border-slate-200 bg-white shadow-sm p-3 sm:p-4"
                right={
                  <div className="text-xs text-slate-500">
                    Selected: <span className="font-semibold text-slate-900">{selectedBrowsers.length}</span>
                  </div>
                }
              >
                <div className="grid gap-1.5">
                  {authBrowserOptions.map((b) => (
                    <label
                      key={b.key}
                      className={[
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition",
                        browsers[b.key] ? "border-indigo-200 bg-indigo-50" : "bg-white hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-sm font-semibold leading-5 text-slate-900">{b.label}</div>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-100">
                            {b.tag}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">{b.note}</div>
                      </div>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-indigo-600"
                        checked={browsers[b.key]}
                        onChange={() => setBrowsers((prev) => ({ ...prev, [b.key]: !prev[b.key] }))}
                      />
                    </label>
                  ))}
                </div>
              </SectionCard>

              <SectionCard
                title="Viewports"
                description="Run responsive screenshots for these sizes."
                className="rounded-2xl border border-slate-200 bg-white shadow-sm p-3 sm:p-4"
                right={
                  <div className="text-xs text-slate-500">
                    Selected: <span className="font-semibold text-slate-900">{selectedViewports.length + customViewports.length}</span>
                  </div>
                }
              >
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Custom viewport</div>
                      <div className="text-xs text-slate-500">Add your own width/height.</div>
                    </div>
                    <button
                      type="button"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                      onClick={() => {
                        const width = Number(customVp.width);
                        const height = Number(customVp.height);
                        if (!customVp.label.trim() || !Number.isFinite(width) || !Number.isFinite(height)) return;
                        setCustomViewports((prev) => [
                          ...prev,
                          { label: customVp.label.trim(), width: Math.round(width), height: Math.round(height) },
                        ]);
                        setCustomVp({ label: "", width: "", height: "" });
                      }}
                    >
                      Add
                    </button>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Label</label>
                      <input className="wtp-input" placeholder="e.g. 1080p desktop" value={customVp.label} onChange={(e) => setCustomVp((p) => ({ ...p, label: e.target.value }))} />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Width</label>
                      <input className="wtp-input" type="number" min={20} placeholder="1440" value={customVp.width} onChange={(e) => setCustomVp((p) => ({ ...p, width: e.target.value }))} />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700">Height</label>
                      <input className="wtp-input" type="number" min={20} placeholder="900" value={customVp.height} onChange={(e) => setCustomVp((p) => ({ ...p, height: e.target.value }))} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 h-64 overflow-y-scroll overflow-x-hidden pr-2">
                  <div className="grid w-full gap-2">
                    {authViewportOptions.map((v) => (
                      <label
                        key={v.key}
                        className={[
                          "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition",
                          viewports[v.key] ? "border-indigo-200 bg-indigo-50" : "bg-white hover:bg-slate-50",
                        ].join(" ")}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="text-sm font-semibold leading-5 text-slate-900">{v.label}</div>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                              {v.group}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">{v.size}</div>
                        </div>
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-indigo-600"
                          checked={viewports[v.key]}
                          onChange={() => setViewports((prev) => ({ ...prev, [v.key]: !prev[v.key] }))}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </SectionCard>
            </div>
          </SectionCard>

        </div>
      </form>

      {activeRuns.length > 0 && showProgressModal
        ? createPortal(
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
              <div className="relative w-full max-w-xl overflow-hidden rounded-[28px] border border-slate-200 bg-white/95 p-6 shadow-2xl">
                <div className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-indigo-100/70 blur-3xl" />
                <div className="pointer-events-none absolute -left-12 -bottom-12 h-32 w-32 rounded-full bg-sky-100/60 blur-3xl" />

                <div className="relative">
                  <div className="flex items-start gap-4">
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 shadow-lg">
                      <div className="absolute inset-0 rounded-2xl bg-white/10 animate-pulse" />
                      <div className="flex items-end gap-1.5">
                        <span className="h-3 w-2.5 rounded-full bg-white/90 animate-bounce [animation-delay:-0.18s]" />
                        <span className="h-5 w-2.5 rounded-full bg-white animate-bounce [animation-delay:-0.08s]" />
                        <span className="h-4 w-2.5 rounded-full bg-white/90 animate-bounce" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700">
                        {pendingRuns.length ? "Running auth test" : "Auth run complete"}
                      </div>
                      <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                        {pendingRuns.length ? "We're working on your auth run" : "Your auth run is complete"}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {pendingRuns.length
                          ? "Signing in, loading the protected page, and saving the result."
                          : "The auth run finished. You can open the result below."}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ml-auto inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
                      onClick={() => setShowProgressModal(false)}
                    >
                      Hide
                    </button>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                    <div className="h-2 w-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-500 transition-all duration-500 animate-pulse"
                        style={{
                          width: `${Math.min(
                            100,
                            (((pendingRuns.length ? loadingStage : loadingSteps.length - 1) + 1) / loadingSteps.length) * 100
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="grid gap-2 p-4">
                      {loadingSteps.map((step, index) => {
                        const stage = pendingRuns.length ? loadingStage : loadingSteps.length - 1;
                        const active = pendingRuns.length && index === stage;
                        const done = index < stage || !pendingRuns.length;

                        return (
                          <div
                            key={step.title}
                            className={[
                              "flex items-start gap-3 rounded-xl border px-3 py-2.5 transition duration-300",
                              done
                                ? "border-emerald-200 bg-emerald-50/70"
                                : active
                                  ? "border-indigo-200 bg-indigo-50"
                                  : "border-slate-200 bg-white",
                            ].join(" ")}
                          >
                            <div
                              className={[
                                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-all duration-300",
                                done
                                  ? "bg-emerald-500 text-white"
                                  : active
                                    ? "bg-indigo-600 text-white animate-pulse shadow-[0_0_0_6px_rgba(79,70,229,0.12)]"
                                    : "bg-slate-200 text-slate-600",
                              ].join(" ")}
                            >
                              {done ? "?" : index + 1}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900">{step.title}</div>
                              <div className="text-xs leading-5 text-slate-600">{step.detail}</div>
                              {active ? (
                                <div className="mt-2 flex items-center gap-1.5">
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.2s]" />
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.1s]" />
                                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce" />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}


