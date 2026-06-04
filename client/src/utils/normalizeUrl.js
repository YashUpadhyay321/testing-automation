export function normalizeHttpUrl(input) {
  if (typeof input !== "string") return "";
  const raw = input.trim();
  if (!raw) return "";
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

export function isProbablyHttpUrl(input) {
  try {
    const u = new URL(normalizeHttpUrl(input));
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

