const { v4: uuidv4 } = require("uuid");
const { runResponsiveScreenshots } = require("./testing/responsiveRunner");
const TestRun = require("../models/TestRun");

function defaultNameFromUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return "Website test";
  }
}

async function createTestRun({ name, url, options }) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  const finalName = name && name.length ? name : defaultNameFromUrl(url);

  await TestRun.create({
    _id: id,
    name: finalName,
    url,
    status: "queued",
    createdAt: new Date(createdAt),
  });

  // Step 2: execute responsive screenshots (Chromium only for now)
  await TestRun.updateOne({ _id: id }, { $set: { status: "running" } });

  try {
    const { screenshots, consoleErrors, networkIssues, resolvedOptions } =
      await runResponsiveScreenshots({
      testRunId: id,
      url,
      options,
    });

    const finishedAt = new Date().toISOString();
    await TestRun.updateOne(
      { _id: id },
      {
        $set: {
          status: "completed",
          finishedAt: new Date(finishedAt),
          options: resolvedOptions,
        },
      }
    );

    return {
      id,
      name: finalName,
      url,
      status: "completed",
      createdAt,
      finishedAt,
      options: resolvedOptions,
      screenshots,
      consoleErrors,
      networkIssues,
    };
  } catch (err) {
    const finishedAt = new Date().toISOString();
    const errorMessage = err?.message || "Test failed";
    await TestRun.updateOne(
      { _id: id },
      { $set: { status: "failed", finishedAt: new Date(finishedAt), errorMessage } }
    );

    return {
      id,
      name: finalName,
      url,
      status: "failed",
      createdAt,
      finishedAt,
      options: options || null,
      screenshots: [],
      consoleErrors: [],
      networkIssues: [],
      error: errorMessage,
    };
  }
}

module.exports = { createTestRun };
