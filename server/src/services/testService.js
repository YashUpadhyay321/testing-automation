const path = require("path");
const { v4: uuidv4 } = require("uuid");
const { db } = require("../database/db");

// NOTE (Step 1):
// Placeholder that only records "queued" runs.
// Step 2 will implement Playwright execution + screenshots.
async function createTestRun({ url }) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  await db().run(
    `
    INSERT INTO test_runs (id, url, status, created_at)
    VALUES (?, ?, ?, ?)
  `,
    [id, url, "queued", createdAt]
  );

  const screenshotsBaseUrl = "/screenshots";
  const screenshotsDir = process.env.SCREENSHOTS_DIR || "./screenshots";

  return {
    id,
    url,
    status: "queued",
    createdAt,
    // For now, empty. Step 2 returns real screenshot paths.
    results: [],
    screenshots: {
      dir: path.resolve(screenshotsDir),
      publicBaseUrl: screenshotsBaseUrl,
    },
  };
}

module.exports = { createTestRun };

