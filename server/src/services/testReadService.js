const TestRun = require("../models/TestRun");
const TestScreenshot = require("../models/TestScreenshot");
const TestConsoleError = require("../models/TestConsoleError");
const TestNetworkIssue = require("../models/TestNetworkIssue");

async function getTestHistory({ limit = 20 }) {
  const runs = await TestRun.find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const runIds = runs.map((r) => r._id);
  const thumbs = await TestScreenshot.aggregate([
    { $match: { testRunId: { $in: runIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$testRunId",
        publicPath: { $first: "$publicPath" },
      },
    },
  ]);
  const thumbMap = new Map(thumbs.map((t) => [t._id, t.publicPath]));

  return runs.map((r) => ({
    id: r._id,
    name: r.name,
    url: r.url,
    status: r.status,
    errorMessage: r.errorMessage || null,
    createdAt: r.createdAt?.toISOString?.() || r.createdAt,
    finishedAt: r.finishedAt?.toISOString?.() || r.finishedAt || null,
    thumbnailPublicPath: thumbMap.get(r._id) || null,
  }));
}

async function getTestRunDetails({ id }) {
  const run = await TestRun.findById(id).lean();
  if (!run) return null;

  const screenshots = await TestScreenshot.find({ testRunId: id })
    .sort({ browser: 1, width: 1 })
    .lean();

  const consoleErrors = await TestConsoleError.find({ testRunId: id })
    .sort({ browser: 1, createdAt: 1 })
    .lean();

  const networkIssues = await TestNetworkIssue.find({ testRunId: id })
    .sort({ browser: 1, createdAt: 1 })
    .lean();

  return {
    id: run._id,
    name: run.name,
    url: run.url,
    status: run.status,
    errorMessage: run.errorMessage || null,
    createdAt: run.createdAt?.toISOString?.() || run.createdAt,
    finishedAt: run.finishedAt?.toISOString?.() || run.finishedAt || null,
    options: run.options || null,
    screenshots: screenshots.map((s) => ({
      id: s._id,
      browser: s.browser,
      viewport: {
        label: s.viewportLabel,
        width: s.width,
        height: s.height,
      },
      publicPath: s.publicPath,
      createdAt: s.createdAt?.toISOString?.() || s.createdAt,
    })),
    consoleErrors: consoleErrors.map((e) => ({
      id: e._id,
      browser: e.browser,
      type: e.type,
      message: e.message,
      url: e.url || null,
      createdAt: e.createdAt?.toISOString?.() || e.createdAt,
    })),
    networkIssues: networkIssues.map((n) => ({
      id: n._id,
      browser: n.browser,
      category: n.category,
      url: n.url,
      method: n.method || null,
      status: n.status ?? null,
      failure: n.failure || null,
      durationMs: n.durationMs ?? null,
      createdAt: n.createdAt?.toISOString?.() || n.createdAt,
    })),
  };
}

module.exports = { getTestHistory, getTestRunDetails };
