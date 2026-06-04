const cheerio = require("cheerio");

async function fetchHtml(url) {
  // node-fetch is ESM; use dynamic import for CommonJS project.
  const { default: fetch } = await import("node-fetch");
  const res = await fetch(url, {
    redirect: "follow",
    headers: {
      "user-agent": "WebTestProSEO/1.0",
      accept: "text/html,application/xhtml+xml",
    },
  });
  const html = await res.text();
  const headers = {};
  for (const [k, v] of res.headers.entries()) headers[String(k).toLowerCase()] = v;
  return { status: res.status, html, headers, finalUrl: res.url };
}

function scoreFromChecks(checks) {
  // Simple SEO score: start 100, subtract for errors/warnings.
  let score = 100;
  for (const c of checks) {
    if (c.level === "error") score -= 10;
    else if (c.level === "warning") score -= 5;
  }
  score = Math.max(0, Math.min(100, score));
  return score / 100;
}

function add(checks, id, level, title, detail) {
  checks.push({ id, level, title, detail });
}

function normalizeUrl(href, baseUrl) {
  try {
    const u = new URL(href, baseUrl);
    return u.toString();
  } catch {
    return null;
  }
}

function headingStructureIssues(headings) {
  // headings = [{ tag: "h1".."h4", text }...]
  // warn if jumps like h2 -> h4
  const toLevel = (tag) => Number(String(tag || "").replace("h", "")) || 0;
  const issues = [];
  let last = 0;
  for (const h of headings) {
    const lvl = toLevel(h.tag);
    if (!lvl) continue;
    if (last && lvl > last + 1) {
      issues.push({
        level: "warning",
        from: `h${last}`,
        to: `h${lvl}`,
        message: "Heading levels should not skip (example: h2 → h4).",
      });
    }
    last = lvl;
  }
  return issues;
}

async function checkBrokenLinks({ baseUrl, links, limit = 25 }) {
  // node-fetch is ESM; use dynamic import for CommonJS project.
  const { default: fetch } = await import("node-fetch");
  const checked = [];
  const seen = new Set();

  const normalized = links
    .map((href) => normalizeUrl(href, baseUrl))
    .filter(Boolean)
    .filter((u) => !u.startsWith("mailto:") && !u.startsWith("tel:"))
    .filter((u) => !u.includes("#"));

  for (const u of normalized) {
    if (seen.has(u)) continue;
    seen.add(u);
    if (checked.length >= limit) break;

    try {
      // HEAD first; fallback to GET when blocked.
      let res = await fetch(u, { method: "HEAD", redirect: "follow" });
      if (res.status === 405 || res.status === 403) {
        res = await fetch(u, { method: "GET", redirect: "follow" });
      }
      checked.push({ url: u, status: res.status });
    } catch (e) {
      checked.push({ url: u, status: null, error: e?.message || "fetch failed" });
    }
  }

  const broken = checked.filter((x) => (typeof x.status === "number" ? x.status >= 400 : true));
  return { checkedCount: checked.length, broken };
}

async function runSeoChecks({ url }) {
  const { status, html, headers, finalUrl } = await fetchHtml(url);
  const $ = cheerio.load(html);
  const checks = [];

  if (status >= 400) add(checks, "http_status", "error", "HTTP status", `Status code ${status}`);

  const title = $("title").first().text().trim();
  if (!title) add(checks, "title_missing", "error", "Missing meta title", "Add a <title> tag.");
  else if (title.length < 10) add(checks, "title_short", "warning", "Title too short", `Length: ${title.length}`);
  else if (title.length > 60) add(checks, "title_long", "warning", "Title too long", `Length: ${title.length}`);

  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || "";
  if (!metaDesc) add(checks, "desc_missing", "warning", "Missing meta description", "Add meta description for better snippets.");
  else if (metaDesc.length < 50) add(checks, "desc_short", "warning", "Description too short", `Length: ${metaDesc.length}`);
  else if (metaDesc.length > 160) add(checks, "desc_long", "warning", "Description too long", `Length: ${metaDesc.length}`);

  const h1Count = $("h1").length;
  if (h1Count === 0) add(checks, "h1_missing", "error", "Missing H1", "Add exactly one H1 for the page.");
  else if (h1Count > 1) add(checks, "h1_multiple", "warning", "Multiple H1 tags", `Count: ${h1Count}`);

  // Heading structure
  const headings = ["h1", "h2", "h3", "h4"].flatMap((tag) =>
    $(tag)
      .map((_, el) => ({ tag, text: $(el).text().trim().slice(0, 80) }))
      .get()
  );
  const headingIssues = headingStructureIssues(headings);
  if (headingIssues.length) {
    add(checks, "heading_structure", "warning", "Heading structure issues", headingIssues[0].message);
  }

  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || "";
  if (!canonical) add(checks, "canonical_missing", "warning", "Missing canonical tag", "Add rel=canonical to avoid duplicates.");
  else {
    const can = normalizeUrl(canonical, finalUrl || url);
    if (!can) add(checks, "canonical_invalid", "warning", "Invalid canonical URL", canonical);
  }

  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || "";
  const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || "";
  if (!ogTitle) add(checks, "og_title_missing", "info", "Missing Open Graph title", "Add og:title for better sharing.");
  if (!ogImage) add(checks, "og_image_missing", "info", "Missing Open Graph image", "Add og:image for better sharing.");

  const robots = $('meta[name="robots"]').attr("content")?.trim() || "";
  if (!robots) add(checks, "robots_meta_missing", "info", "No robots meta tag", "Optional: add robots meta tag if needed.");

  // Alt tags
  const images = $("img").toArray();
  const missingAlt = images.filter((img) => !($(img).attr("alt") ?? "").trim()).length;
  if (missingAlt > 0)
    add(checks, "alt_missing", "warning", "Images missing alt text", `Count: ${missingAlt}`);

  // Mixed content (https page referencing http assets/links)
  try {
    const u = new URL(finalUrl || url);
    if (u.protocol === "https:") {
      const httpRefs = $("a[href],img[src],script[src],link[href]")
        .toArray()
        .map((el) => $(el).attr("href") || $(el).attr("src") || "")
        .map((s) => String(s || "").trim())
        .filter((s) => s.startsWith("http://"));
      if (httpRefs.length) {
        add(checks, "mixed_content", "warning", "Mixed content detected", `Found ${httpRefs.length} http:// references on an https page.`);
      }
    }
  } catch {
    // ignore
  }

  // Basic security headers (often relevant to SEO + quality)
  const headerChecks = [
    { key: "content-security-policy", id: "csp", title: "Content Security Policy (CSP)" },
    { key: "strict-transport-security", id: "hsts", title: "HSTS" },
    { key: "x-content-type-options", id: "xcto", title: "X-Content-Type-Options" },
    { key: "x-frame-options", id: "xfo", title: "X-Frame-Options" },
    { key: "referrer-policy", id: "referrer", title: "Referrer-Policy" },
  ];
  for (const hc of headerChecks) {
    if (!headers?.[hc.key]) add(checks, `header_${hc.id}_missing`, "info", `${hc.title} missing`, `Missing response header: ${hc.key}`);
  }

  // robots.txt and sitemap.xml presence (best-effort)
  try {
    const u = new URL(url);
    const robotsUrl = `${u.origin}/robots.txt`;
    const sitemapUrl = `${u.origin}/sitemap.xml`;
    const { default: fetch } = await import("node-fetch");
    const r1 = await fetch(robotsUrl);
    if (r1.status >= 400) add(checks, "robots_txt_missing", "warning", "robots.txt missing", robotsUrl);
    const r2 = await fetch(sitemapUrl);
    if (r2.status >= 400) add(checks, "sitemap_missing", "info", "sitemap.xml not found", sitemapUrl);
  } catch {
    // ignore
  }

  // Broken links (sample)
  const links = $("a[href]")
    .toArray()
    .map((a) => $(a).attr("href"))
    .filter(Boolean);
  const { checkedCount, broken } = await checkBrokenLinks({ baseUrl: finalUrl || url, links, limit: 25 });
  if (broken.length) {
    add(checks, "broken_links", "warning", "Broken links detected", `Found ${broken.length} broken links (checked ${checkedCount}).`);
  }

  const score = scoreFromChecks(checks);
  const summary = {
    score,
    counts: {
      error: checks.filter((c) => c.level === "error").length,
      warning: checks.filter((c) => c.level === "warning").length,
      info: checks.filter((c) => c.level === "info").length,
    },
  };

  return {
    score,
    summary,
    raw: {
      url: finalUrl || url,
      title,
      metaDescription: metaDesc,
      headings,
      headingIssues,
      canonical,
      openGraph: { ogTitle, ogImage },
      headers,
      brokenLinks: { checkedCount, broken },
      checks,
    },
  };
}

module.exports = { runSeoChecks };
