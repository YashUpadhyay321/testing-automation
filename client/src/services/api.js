import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000",
  timeout: 60_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("wtp_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function startTest(url) {
  const res = await api.post("/api/test/start", { url });
  return res.data;
}

export async function health() {
  const res = await api.get("/api/health");
  return res.data;
}

export default api;

