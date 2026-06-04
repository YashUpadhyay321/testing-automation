function normalizeHttpUrl(input) {
  if (!input || typeof input !== "string") return null;

  const raw = input.trim();
  if (!raw) return null;

  // Allow users to type: example.com, www.example.com, example.com/path
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    const parsed = new URL(withScheme);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

module.exports = { normalizeHttpUrl };

