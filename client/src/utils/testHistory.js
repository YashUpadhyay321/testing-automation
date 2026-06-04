const KEY = "wtp_history_v1";

export function getTestHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTestRun(run) {
  const history = getTestHistory();
  const next = [run, ...history].slice(0, 50);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

