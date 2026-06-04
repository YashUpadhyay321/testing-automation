import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { health } from "../services/api";

export default function Navbar({
  title = "WebTestPro",
  onMenu,
}) {
  const navigate = useNavigate();
  const [apiOk, setApiOk] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await health();
        if (!alive) return;
        setApiOk(true);
      } catch {
        if (!alive) return;
        setApiOk(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onMenu}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm hover:bg-slate-50 md:hidden"
            aria-label="Open menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm ring-1 ring-white/10 md:flex">
            <span className="text-sm font-bold">WP</span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden text-sm font-semibold text-slate-900 md:block">
                WebTestPro
              </div>
              <span className="hidden text-slate-300 md:inline">/</span>
              <div className="truncate text-sm font-semibold text-slate-900">
                {title}
              </div>
              <span className="hidden text-slate-300 sm:inline">•</span>
              <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
                <span
                  className={[
                    "h-2 w-2 rounded-full",
                    apiOk === null
                      ? "bg-slate-300"
                      : apiOk
                        ? "bg-emerald-500"
                        : "bg-red-500",
                  ].join(" ")}
                />
                API {apiOk === false ? "offline" : "online"}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="hidden wtp-btn-primary sm:inline-flex"
            onClick={() => navigate("/new-test")}
            title="Create a new test"
          >
            + New Test
          </button>
        </div>
      </div>
      <div className="h-[2px] bg-gradient-to-r from-indigo-500 via-violet-400 to-transparent" />
    </header>
  );
}
