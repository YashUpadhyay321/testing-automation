import { NavLink } from "react-router-dom";

const linkBase =
  "block rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100";

export default function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r bg-white p-4 md:block">
      <div className="mb-6">
        <div className="text-lg font-semibold">WebTestPro</div>
        <div className="text-xs text-slate-500">Website Testing Tool</div>
      </div>

      <nav className="space-y-1">
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            `${linkBase} ${
              isActive ? "bg-slate-100 text-slate-900" : "text-slate-700"
            }`
          }
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/new-test"
          className={({ isActive }) =>
            `${linkBase} ${
              isActive ? "bg-slate-100 text-slate-900" : "text-slate-700"
            }`
          }
        >
          New Test
        </NavLink>
      </nav>
    </aside>
  );
}

