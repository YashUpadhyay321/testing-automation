import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const navItems = [
  {
    key: "dashboard",
    to: "/dashboard",
    label: "Dashboard",
    iconColor: "#6d28d9",
    activeColor: "#5b31f4",
    match: (pathname) =>
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/test-report") ||
      pathname.startsWith("/results"),
  },
  {
    key: "test",
    to: "/new-test",
    label: "New Test",
    iconColor: "#5b4ce6",
    activeColor: "#5b4ce6",
    match: (pathname) => pathname.startsWith("/new-test"),
  },
  {
    key: "insights",
    to: "/page-insights",
    label: "Page Insights",
    iconColor: "#28c982",
    activeColor: "#28c982",
    match: (pathname) =>
      pathname.startsWith("/page-insights") ||
      pathname.startsWith("/page-insights-reports"),
  },
  {
    key: "preview",
    to: "/live-preview",
    label: "Live Preview",
    iconColor: "#3b82f6",
    activeColor: "#3b82f6",
    match: (pathname) => pathname.startsWith("/live-preview"),
  },
  {
    key: "auth",
    to: "/auth-testing",
    label: "Auth Testing",
    iconColor: "#8b5cf6",
    activeColor: "#8b5cf6",
    match: (pathname) => pathname.startsWith("/auth-testing"),
  },
  {
    key: "design",
    to: "/design-validation",
    label: "Design Validation",
    iconColor: "#f59e0b",
    activeColor: "#f59e0b",
    match: (pathname) =>
      pathname.startsWith("/design-validation") ||
      pathname.startsWith("/design-reports"),
  },
];

function Icon({ name, color }) {
  const props = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    style: { color, display: "block" },
  };

  if (name === "dashboard") {
    return (
      <svg {...props}>
        <rect x="4" y="4" width="7" height="7" rx="1.8" fill="currentColor" />
        <rect x="13" y="4" width="7" height="7" rx="1.8" fill="currentColor" />
        <rect x="4" y="13" width="7" height="7" rx="1.8" fill="currentColor" />
        <rect x="13" y="13" width="7" height="7" rx="1.8" fill="currentColor" />
      </svg>
    );
  }

  if (name === "test") {
    return (
      <svg {...props}>
        <path
          d="M8 3.75h6.5l4.75 4.75V20A1.25 1.25 0 0 1 18 21.25H8A1.25 1.25 0 0 1 6.75 20V5A1.25 1.25 0 0 1 8 3.75Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 3.75V8.5h4.75M12 11.25v7.5M8.25 15H15.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (name === "insights") {
    return (
      <svg {...props}>
        <path d="M5 18.25h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M8 16v-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M12 16V6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 16v-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (name === "preview") {
    return (
      <svg {...props}>
        <rect x="4" y="5" width="16" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M10 19h4M12 16v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (name === "auth") {
    return (
      <svg {...props}>
        <path
          d="M7.5 11V8.75a4.5 4.5 0 0 1 9 0V11"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M12 14.25v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg {...props}>
      <path
        d="M12 3.5 5.75 6v5.5c0 4.3 2.63 8.32 6.25 9.5 3.62-1.18 6.25-5.2 6.25-9.5V6L12 3.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m9.5 12.25 1.75 1.75 3.75-4.25"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HeaderArtwork() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 20,
          right: 20,
          display: "grid",
          gridTemplateColumns: "repeat(4, 5px)",
          gap: 7,
          opacity: 0.9,
        }}
      >
        {Array.from({ length: 8 }).map((_, index) => (
          <span
            key={index}
            style={{
              width: 5,
              height: 5,
              borderRadius: 9999,
              background: "#eddfff",
              display: "block",
            }}
          />
        ))}
      </div>

      <div
        style={{
          position: "absolute",
          right: 0,
          bottom: 0,
          width: 128,
          height: 68,
          opacity: 0.85,
          pointerEvents: "none",
        }}
      >
        <svg viewBox="0 0 240 120" style={{ width: "100%", height: "100%" }}>
          <path d="M15 116c42-30 74-38 112-67 31-23 59-36 113-49" stroke="#eddfff" strokeWidth="1.4" fill="none" />
          <path d="M34 120c38-27 70-38 105-63 31-21 58-33 101-44" stroke="#f0e5ff" strokeWidth="1.25" fill="none" />
          <path d="M58 120c35-24 64-37 96-58 29-19 53-30 86-40" stroke="#f5efff" strokeWidth="1.15" fill="none" />
          <path d="M86 120c28-19 51-31 79-49 24-16 42-25 74-34" stroke="#f6f2ff" strokeWidth="1.05" fill="none" />
        </svg>
      </div>
    </>
  );
}

function BrandHeader() {
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        minHeight: 118,
        padding: "18px 16px 14px",
        background: "linear-gradient(180deg, #ffffff 0%, #ffffff 70%, #fdfaff 100%)",
      }}
    >
      <HeaderArtwork />

      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: 56,
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            background: "linear-gradient(135deg, #7c3aed 0%, #6d28d9 60%, #5b21b6 100%)",
            color: "#ffffff",
            display: "grid",
            placeItems: "center",
            boxShadow: "0 10px 18px rgba(109,40,217,0.18)",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 20, fontWeight: 900, lineHeight: 1 }}>WP</span>
        </div>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              lineHeight: 1.05,
              color: "#0f172a",
              letterSpacing: "-0.03em",
              whiteSpace: "nowrap",
            }}
          >
            WebTestPro
          </div>
          <div
            style={{
              marginTop: 4,
              fontSize: 10.5,
              lineHeight: 1.3,
              color: "#7b8db0",
              fontWeight: 500,
              whiteSpace: "nowrap",
            }}
          >
            Website Testing Tool
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarItem({ item, active, onClick }) {
  return (
    <NavLink
      to={item.to}
      onClick={onClick}
      style={{ display: "block", textDecoration: "none" }}
    >
      <div style={{ position: "relative", paddingLeft: 10 }}>
        {active ? (
          <span
            style={{
              position: "absolute",
              left: 2,
              top: "50%",
              transform: "translateY(-50%)",
              width: 4,
              height: 48,
              borderRadius: 9999,
              background: "linear-gradient(180deg, #7c3aed 0%, #8b5cf6 100%)",
              boxShadow: "0 8px 14px rgba(109,40,217,0.16)",
            }}
          />
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            minHeight: 58,
            padding: "8px 12px 8px 14px",
            borderRadius: 20,
            background: active
              ? "linear-gradient(90deg, rgba(247,243,255,0.98), rgba(252,248,255,0.96))"
              : "transparent",
            boxShadow: active ? "0 10px 24px rgba(148,163,184,0.08)" : "none",
          }}
        >
          <span
            style={{
              width: 42,
              height: 42,
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
              borderRadius: 14,
              background: "#ffffff",
              border: active ? "1px solid #e9ddff" : "1px solid #eef2f7",
              boxShadow: "0 6px 14px rgba(148,163,184,0.08)",
            }}
          >
            <Icon name={item.key} color={active ? item.activeColor : item.iconColor} />
          </span>

          <span
            style={{
              fontSize: 13.5,
              lineHeight: 1.2,
              fontWeight: active ? 700 : 500,
              color: active ? "#5b31f4" : "#16213b",
              letterSpacing: "-0.02em",
            }}
          >
            {item.label}
          </span>
        </div>
      </div>
    </NavLink>
  );
}

function LogoutBlock({ onLogout }) {
  return (
    <button
      type="button"
      onClick={onLogout}
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "14px 16px 16px",
        background: "transparent",
        border: "none",
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          background: "#ffffff",
          border: "1px solid #fecaca",
          boxShadow: "0 12px 24px rgba(148,163,184,0.08)",
          color: "#dc2626",
        }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
          <path
            d="M10 6H7.75A1.75 1.75 0 0 0 6 7.75v8.5C6 17.216 6.784 18 7.75 18H10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M14 8l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 12H10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#16213b", lineHeight: 1.2 }}>
          Logout
        </div>
        <div style={{ marginTop: 2, fontSize: 10, color: "#7b8db0", lineHeight: 1.3 }}>
          End current session
        </div>
      </div>
    </button>
  );
}

function SidebarPanel({ onClose }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();

  function logout() {
    signOut();
    onClose?.();
    navigate("/login");
  }

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 24,
        border: "1px solid rgba(226,232,240,0.95)",
        background: "linear-gradient(180deg, rgba(255,255,255,0.99), rgba(252,253,255,0.99))",
        boxShadow: "0 24px 80px rgba(148,163,184,0.18)",
      }}
    >
      <BrandHeader />
      <div style={{ height: 1, background: "rgba(226,232,240,0.95)" }} />

      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: "10px 12px 10px",
          overflowY: "auto",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        <nav style={{ display: "grid", gap: 4 }}>
          {navItems.map((item) => (
            <SidebarItem
              key={item.key}
              item={item}
              active={item.match(pathname)}
              onClick={onClose}
            />
          ))}
        </nav>
      </div>

      <LogoutBlock onLogout={logout} />
    </div>
  );
}

export default function Sidebar({ open = false, onClose = () => {} }) {
  return (
    <>
      <aside className="hidden h-full shrink-0 box-border p-2 xl:block" style={{ width: 270 }}>
        <SidebarPanel />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/35 backdrop-blur-sm"
            aria-label="Close menu"
            onClick={onClose}
          />

          <aside className="absolute left-0 top-0 h-full max-w-[92vw] box-border p-2" style={{ width: 270 }}>
            <div className="relative h-full">
              <button
                type="button"
                className="absolute right-5 top-5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm"
                onClick={onClose}
                aria-label="Close menu"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M6 6l12 12M18 6 6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              <SidebarPanel onClose={onClose} />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
