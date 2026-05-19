import { useNavigate } from "react-router-dom";
import { useState } from "react";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("demo@webtestpro.dev");
  const [password, setPassword] = useState("password");

  async function onSubmit(e) {
    e.preventDefault();

    // Step 1: simple placeholder auth.
    // Step 5+ can replace this with real JWT login from server.
    if (!email || !password) return;

    localStorage.setItem("wtp_token", "demo-token");
    navigate("/dashboard");
  }

  return (
    <div className="flex h-full items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">WebTestPro</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in to continue</p>

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div>
            <label className="text-sm font-medium">Email</label>
            <input
              className="mt-1 w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-slate-200"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Password</label>
            <input
              className="mt-1 w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-slate-200"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="••••••••"
            />
          </div>

          <button
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-white hover:bg-slate-800"
            type="submit"
          >
            Login
          </button>
        </form>
      </div>
    </div>
  );
}

