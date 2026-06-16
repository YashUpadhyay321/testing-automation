const { v4: uuidv4 } = require("uuid");
const { runResponsiveScreenshots } = require("./testing/responsiveRunner");
const TestRun = require("../models/TestRun");
const { isMongoConnected } = require("../database/mongo");
const { upsertLocalRun } = require("../storage/localTestStore");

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
  const useMongo = isMongoConnected();

  if (useMongo) {
    await TestRun.create({
      _id: id,
      name: finalName,
      url,
      status: "queued",
      createdAt: new Date(createdAt),
    });
  } else {
    await upsertLocalRun({
      id,
      name: finalName,
      url,
      status: "queued",
      createdAt,
      screenshots: [],
      consoleErrors: [],
      networkIssues: [],
    });
  }

  // Step 2: execute responsive screenshots (Chromium only for now)
  if (useMongo) {
    await TestRun.updateOne({ _id: id }, { $set: { status: "running" } });
  } else {
    await upsertLocalRun({
      id,
      name: finalName,
      url,
      status: "running",
      createdAt,
      screenshots: [],
      consoleErrors: [],
      networkIssues: [],
    });
  }

  const markRunning = async () => {
    if (useMongo) {
      await TestRun.updateOne({ _id: id }, { $set: { status: "running" } });
    } else {
      await upsertLocalRun({
        id,
        name: finalName,
        url,
        status: "running",
        createdAt,
        screenshots: [],
        consoleErrors: [],
        networkIssues: [],
      });
    }
  };

  try {
    const { screenshots, consoleErrors, networkIssues, resolvedOptions } =
      await runResponsiveScreenshots({
      testRunId: id,
      url,
      options,
      persistToDb: useMongo,
    });

    const finishedAt = new Date().toISOString();
    if (useMongo) {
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
    } else {
      await upsertLocalRun({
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
      });
    }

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
    if (useMongo) {
      await TestRun.updateOne(
        { _id: id },
        { $set: { status: "failed", finishedAt: new Date(finishedAt), errorMessage } }
      );
    } else {
      await upsertLocalRun({
        id,
        name: finalName,
        url,
        status: "failed",
        createdAt,
        finishedAt,
        errorMessage,
        options: options || null,
        screenshots: [],
        consoleErrors: [],
        networkIssues: [],
      });
    }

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
