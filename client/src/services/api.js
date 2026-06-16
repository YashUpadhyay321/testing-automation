import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
  // Some tests can take > 60s (multi-browser + multiple viewports).
  // Keep this high so the UI doesn't timeout while the backend works.
  timeout: 300_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("wtp_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function startTest({ name, url, options }) {
  const res = await api.post("/api/test/start", { name, url, options });
  return res.data;
}

export async function startAuthTest(payload) {
  try {
    const res = await api.post("/api/test/auth-start", payload);
    return res.data;
  } catch (err) {
    const status = err?.response?.status;
    const retryable =
      !status ||
      status >= 500 ||
      String(err?.code || "").toUpperCase() === "ECONNABORTED" ||
      String(err?.message || "").toLowerCase().includes("connection refused");

    if (!retryable) throw err;

    await new Promise((resolve) => setTimeout(resolve, 1200));
    const res = await api.post("/api/test/auth-start", payload);
    return res.data;
  }
}

export async function getHistory(limit = 20) {
  const res = await api.get("/api/test/history", { params: { limit } });
  return res.data;
}

export async function getTestRun(id) {
  const res = await api.get(`/api/test/${id}`);
  return res.data;
}

export async function deleteTestRun(id) {
  const res = await api.delete(`/api/test/${id}`);
  return res.data;
}

export async function health() {
  const res = await api.get("/api/health");
  return res.data;
}

export async function runSeoAudit({ name, url }) {
  const res = await api.post("/api/audit/seo", { name, url });
  return res.data;
}

export async function runPerformanceAudit({ name, url }) {
  const res = await api.post("/api/audit/performance", { name, url });
  return res.data;
}

export async function runAccessibilityAudit({ name, url }) {
  const res = await api.post("/api/audit/accessibility", { name, url });
  return res.data;
}

export async function getAudit(id) {
  const res = await api.get(`/api/audit/${id}`);
  return res.data;
}

export async function getAuditHistory({ type, limit = 20 } = {}) {
  const res = await api.get("/api/audit/history", { params: { type, limit } });
  return res.data;
}

export async function runAuditSuite({ name, url, include } = {}) {
  const res = await api.post("/api/audit/suite", { name, url, include });
  return res.data;
}

export async function getAuditSuiteHistory(limit = 20) {
  const res = await api.get("/api/audit/suite/history", { params: { limit } });
  return res.data;
}

export async function getAuditSuite(id) {
  const res = await api.get(`/api/audit/suite/${id}`);
  return res.data;
}

export async function deleteAuditSuite(id) {
  const res = await api.delete(`/api/audit/suite/${id}`);
  return res.data;
}

export async function getDesignHistory(limit = 20) {
  const res = await api.get("/api/design/history", { params: { limit } });
  return res.data;
}

export async function getDesignRun(id) {
  const res = await api.get(`/api/design/${id}`);
  return res.data;
}

export async function runDesignValidationUpload({ name, websiteUrl, designFile }) {
  const form = new FormData();
  form.append("name", name || "");
  form.append("websiteUrl", websiteUrl);
  form.append("designImage", designFile);
  const res = await api.post("/api/design/validate-upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}


export default api;
