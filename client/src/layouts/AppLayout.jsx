import { Outlet, useLocation } from "react-router-dom";
import { useMemo, useState } from "react";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";

export default function AppLayout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const isPageInsights = location.pathname.startsWith("/page-insights");

  const title = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith("/dashboard")) return "Dashboard";
    if (path.startsWith("/test-report")) return "Test report";
    if (path.startsWith("/page-insights-reports")) return "Page Insights reports";
    if (path.startsWith("/design-reports")) return "Design reports";
    if (path.startsWith("/new-test")) return "New Test";
    if (path.startsWith("/results")) return "Results";
    if (path.startsWith("/page-insights")) return "Page Insights";
    if (path.startsWith("/design-validation")) return "Design Validation";
    return "WebTestPro";
  }, [location.pathname]);

  return (
    <div className="h-full wtp-page-bg text-slate-900">
      <div className="flex h-full">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Navbar
            title={title}
            onMenu={() => setSidebarOpen((v) => !v)}
          />
          <main className={`flex-1 ${isPageInsights ? "overflow-hidden" : "overflow-auto"}`}>
            <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col p-4 sm:p-6">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
