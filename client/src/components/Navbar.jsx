import { useNavigate } from "react-router-dom";

export default function Navbar() {
  const navigate = useNavigate();

  function logout() {
    localStorage.removeItem("wtp_token");
    navigate("/login");
  }

  return (
    <header className="flex items-center justify-between border-b bg-white px-6 py-3">
      <div className="text-sm text-slate-600">
        Simple, open-source web testing
      </div>
      <button
        onClick={logout}
        className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
      >
        Logout
      </button>
    </header>
  );
}

