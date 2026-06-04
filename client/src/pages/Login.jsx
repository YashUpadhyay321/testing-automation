import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z" stroke="currentColor" strokeWidth="2" />
      <path d="m5 8 6.1 4.58a1.5 1.5 0 0 0 1.8 0L19 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="10" width="14" height="10" rx="2.5" stroke="currentColor" strokeWidth="2" />
      <path d="M8.5 10V7.75A3.5 3.5 0 0 1 12 4.25a3.5 3.5 0 0 1 3.5 3.5V10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function EyeIcon({ open }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2.75 12S6.5 5.75 12 5.75 21.25 12 21.25 12 17.5 18.25 12 18.25 2.75 12 2.75 12Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="2" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3 21 21M10.6 10.6A2 2 0 0 0 13.4 13.4M9.88 5.95A10.6 10.6 0 0 1 12 5.75c5.5 0 9.25 6.25 9.25 6.25a16.8 16.8 0 0 1-3.14 3.85M6.1 6.1A17.46 17.46 0 0 0 2.75 12S6.5 18.25 12 18.25c1.39 0 2.68-.4 3.84-.98" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Field({ label, icon, right, ...props }) {
  return (
    <label style={{ display: "block" }}>
      <div style={{ marginBottom: 8, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>{label}</div>
      <div style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "#6d28d9", pointerEvents: "none" }}>
          {icon}
        </span>
        <input
          {...props}
          style={{
            width: "100%",
            height: 52,
            borderRadius: 14,
            border: "1px solid #dbe3f1",
            background: "#fff",
            paddingLeft: 46,
            paddingRight: 46,
            fontSize: 15,
            color: "#0f172a",
            outline: "none",
            boxSizing: "border-box",
          }}
        />
        {right ? <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", color: "#64748b" }}>{right}</span> : null}
      </div>
    </label>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("demo@webtestpro.dev");
  const [password, setPassword] = useState("password");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);

  function onSubmit(e) {
    e.preventDefault();
    if (!email || !password) return;
    signIn({ email });
    navigate("/dashboard");
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        overflowX: "hidden",
        overflowY: "auto",
        background:
          "radial-gradient(circle at 15% 0%, rgba(124,58,237,0.12), transparent 28%), radial-gradient(circle at 85% 10%, rgba(99,102,241,0.10), transparent 25%), radial-gradient(circle at 20% 85%, rgba(139,92,246,0.10), transparent 28%), #f8f8ff",
      }}
    >
      <div
        style={{
          position: "relative",
          minHeight: "100vh",
          boxSizing: "border-box",
          padding: "12px",
          maxWidth: 1080,
          margin: "0 auto",
        }}
      >
        <div className="login-line" aria-hidden="true" />
        <div
          className="login-shell flex flex-col lg:flex-row"
          style={{
            overflow: "hidden",
            borderRadius: 20,
            border: "1px solid rgba(226,232,240,0.95)",
            background: "#fff",
            boxShadow: "0 24px 80px rgba(99,102,241,0.10)",
            minHeight: "calc(100vh - 72px)",
          }}
        >
          <aside
            className="login-brand lg:w-[300px] lg:min-w-[300px] lg:flex-none"
            style={{
              background: "linear-gradient(135deg, #6f45f5 0%, #5b38ec 48%, #7b2ff7 100%)",
              color: "#fff",
              position: "relative",
              overflow: "hidden",
              padding: "22px 20px",
            }}
          >
            <div
              className="hidden sm:block"
              style={{ position: "absolute", left: -80, top: -80, width: 240, height: 240, borderRadius: 9999, background: "rgba(255,255,255,0.10)" }}
            />
            <div className="hidden sm:block" style={{ position: "absolute", right: 24, top: 24 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 8px)", gap: 10 }}>
                {Array.from({ length: 12 }).map((_, index) => (
                  <span key={index} style={{ width: 8, height: 8, borderRadius: 9999, background: "rgba(255,255,255,0.38)" }} />
                ))}
              </div>
            </div>
            <div className="hidden sm:block" style={{ position: "absolute", right: -60, bottom: -70, width: 280, height: 280, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.10)" }} />
            <div className="hidden sm:block" style={{ position: "absolute", right: -94, bottom: -112, width: 340, height: 340, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.08)" }} />

            <div className="relative flex h-full flex-col">
              <div style={{ width: 64, height: 64, borderRadius: 18, background: "#fff", color: "#6d28d9", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 900, boxShadow: "0 18px 44px rgba(17,24,39,0.14)" }}>
                WP
              </div>

              <div style={{ marginTop: 24, maxWidth: 260 }}>
                <div className="login-brand-title lg:text-[34px]" style={{ fontSize: 30, lineHeight: 1.02, fontWeight: 800, letterSpacing: "-0.04em" }}>WebTestPro</div>
                <div className="login-brand-subtitle lg:text-[14px]" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.2, fontWeight: 500, opacity: 0.92 }}>Website Testing Tool</div>
              <div className="login-brand-copy lg:mt-6 lg:text-[12px]" style={{ marginTop: 16, fontSize: 13, lineHeight: 1.65, opacity: 0.9 }}>
                  Run, analyze and improve your website performance with ease.
                </div>
              </div>

              <div className="hidden sm:block lg:mt-auto" style={{ marginTop: "auto" }}>
                <div style={{ width: 160, height: 160, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.12)" }} />
                <div style={{ width: 200, height: 200, marginTop: -132, marginLeft: 18, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.10)" }} />
                <div style={{ width: 240, height: 240, marginTop: -160, marginLeft: 30, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.08)" }} />
              </div>
            </div>
          </aside>

          <section
            className="login-main flex-1 lg:flex lg:items-center"
            style={{
              minWidth: 0,
              padding: "16px 18px 16px",
              background:
                "radial-gradient(circle at 22% 0%, rgba(124,58,237,0.05), transparent 34%), radial-gradient(circle at 88% 88%, rgba(99,102,241,0.05), transparent 28%), #fff",
            }}
          >
            <div className="login-main-inner lg:max-w-[620px]" style={{ width: "100%", maxWidth: 700, margin: "0 auto" }}>
              <div className="login-title lg:text-[34px]" style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.05em", color: "#0f172a", lineHeight: 1 }}>
                Welcome back
              </div>
              <div className="login-subtitle lg:mt-4 lg:text-[15px]" style={{ marginTop: 8, fontSize: 15, color: "#64748b" }}>Sign in to continue to WebTestPro</div>

              <form onSubmit={onSubmit} className="login-form lg:mt-10" style={{ marginTop: 18 }}>
                <div className="login-grid lg:gap-7" style={{ display: "grid", gap: 12 }}>
                  <Field
                    label="Email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="demo@webtestpro.dev"
                    icon={<MailIcon />}
                  />

                  <Field
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="password"
                    icon={<LockIcon />}
                    right={
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        style={{ border: "none", background: "transparent", color: "#64748b", padding: 0, cursor: "pointer" }}
                      >
                        <EyeIcon open={showPassword} />
                      </button>
                    }
                  />

                    <div className="login-row lg:flex-row lg:items-center lg:justify-between" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, fontSize: 14, color: "#475569", marginTop: 2 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                          style={{ width: 16, height: 16, accentColor: "#6d28d9" }}
                        />
                        <span>Remember me</span>
                      </label>
                    <button type="button" style={{ border: "none", background: "transparent", color: "#6d28d9", fontWeight: 600, cursor: "pointer", padding: 0 }}>
                      Forgot password?
                    </button>
                  </div>

                  <button
                    className="login-button lg:mt-2"
                    type="submit"
                    style={{
                      height: 48,
                      border: "none",
                      borderRadius: 14,
                      color: "#fff",
                      fontSize: 15,
                      fontWeight: 700,
                      background: "linear-gradient(90deg, #4f46e5 0%, #6d28d9 55%, #7c3aed 100%)",
                      boxShadow: "0 16px 36px rgba(109,40,217,0.24)",
                      cursor: "pointer",
                    }}
                  >
                    Login
                  </button>

                </div>
              </form>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
