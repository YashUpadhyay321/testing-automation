import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";

import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import NewTest from "./pages/NewTest";
import Results from "./pages/Results";
import PublicReport from "./pages/PublicReport";
import TestReport from "./pages/TestReport";
import PageInsightsReports from "./pages/PageInsightsReports";
import DesignReports from "./pages/DesignReports";
import DesignValidation from "./pages/DesignValidation";
import PageInsights from "./pages/PageInsights";
import LivePreview from "./pages/LivePreview";
import AuthTesting from "./pages/AuthTesting";
import { useAuth } from "./context/AuthContext";

function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

function PublicOnly({ children }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

function ResultsRoute() {
  const { id } = useParams();
  return <Results key={id} />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <Login />
            </PublicOnly>
          }
        />
        <Route path="/share/:id" element={<PublicReport />} />

        <Route
          path="/"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="test-report" element={<TestReport />} />
          <Route path="page-insights-reports" element={<PageInsightsReports />} />
          <Route path="design-reports" element={<DesignReports />} />
          <Route path="new-test" element={<NewTest />} />
          <Route path="results/:id" element={<ResultsRoute />} />
          <Route path="page-insights" element={<PageInsights />} />
          <Route path="live-preview" element={<LivePreview />} />
          <Route path="auth-testing" element={<AuthTesting />} />
          <Route path="design-validation" element={<DesignValidation />} />
          <Route path="figma-test" element={<Navigate to="/design-validation" replace />} />
          <Route path="design" element={<Navigate to="/design-validation" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
