function riskLevel({ consoleErrors = 0, networkIssues = 0 }) {
  if (consoleErrors > 0) return "High";
  if (networkIssues > 10) return "Medium";
  if (networkIssues > 0) return "Low";
  return "None";
}

export function buildInsights(test) {
  const consoleCount = test?.consoleErrors?.length || 0;
  const networkCount = test?.networkIssues?.length || 0;
  const shotCount = test?.screenshots?.length || 0;

  const risk = riskLevel({ consoleErrors: consoleCount, networkIssues: networkCount });

  const items = [];
  items.push({
    title: "Run summary",
    detail: `Screenshots: ${shotCount}, Network issues: ${networkCount}, Console errors: ${consoleCount}`,
  });

  if (consoleCount > 0) {
    items.push({
      title: "Fix console errors first",
      detail: "Console errors often break user flows and can hide layout or network problems.",
    });
  }

  const hasFailed = (test?.networkIssues || []).some((n) => n.category === "failed");
  const hasHttpErrors = (test?.networkIssues || []).some((n) => n.category === "http_error");
  const hasSlow = (test?.networkIssues || []).some((n) => n.category === "slow");

  if (hasFailed) {
    items.push({
      title: "Investigate failed requests",
      detail: "Look for blocked third-party scripts, DNS failures, or CORS/network interruptions.",
    });
  }
  if (hasHttpErrors) {
    items.push({
      title: "Resolve 4xx/5xx responses",
      detail: "Broken assets or API errors can cause missing UI, broken images, or blank pages.",
    });
  }
  if (hasSlow) {
    const slowMs = test?.options?.slowMs;
    items.push({
      title: "Optimize slow requests",
      detail: slowMs
        ? `Some requests exceeded ${slowMs}ms. Consider caching, compression, or CDN for large assets.`
        : "Some requests were slow. Consider caching, compression, or CDN for large assets.",
    });
  }

  return { risk, items };
}

