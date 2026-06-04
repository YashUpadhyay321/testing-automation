export default function Tabs({ tabs, activeKey, onChange }) {
  return (
    <div className="inline-flex w-full flex-wrap gap-1 rounded-2xl border border-slate-200/70 bg-white/90 p-1 shadow-sm backdrop-blur">
      {tabs.map((t) => {
        const active = t.key === activeKey;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={[
              "rounded-xl px-3 py-2 text-sm font-semibold transition",
              active
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm ring-1 ring-inset ring-white/10"
                : "text-slate-700 hover:bg-slate-50",
            ].join(" ")}
          >
            <span className="inline-flex items-center gap-2">
              {t.label}
              {typeof t.count === "number" ? (
                <span
                  className={[
                    "rounded-full px-2 py-0.5 text-xs font-bold",
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700",
                  ].join(" ")}
                >
                  {t.count}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
