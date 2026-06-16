const TestRun = require("../models/TestRun");
const TestScreenshot = require("../models/TestScreenshot");
const TestConsoleError = require("../models/TestConsoleError");
const TestNetworkIssue = require("../models/TestNetworkIssue");
const { isMongoConnected } = require("../database/mongo");
const { getLocalHistory, getLocalRunById } = require("../storage/localTestStore");

function durationMs(createdAt, finishedAt) {
  const start = new Date(createdAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, end - start);
}

async function getTestHistory({ limit = 20 }) {
  if (!isMongoConnected()) {
    return await getLocalHistory({ limit });
  }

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
        thumbnailPublicPath: { $first: "$thumbnailPublicPath" },
      },
    },
  ]);
  const thumbMap = new Map(
    thumbs.map((t) => [t._id, t.thumbnailPublicPath || t.publicPath || null])
  );

  const [screenshotCounts, consoleCounts, networkCounts] = await Promise.all([
    TestScreenshot.aggregate([
      { $match: { testRunId: { $in: runIds } } },
      { $group: { _id: "$testRunId", count: { $sum: 1 } } },
    ]),
    TestConsoleError.aggregate([
      { $match: { testRunId: { $in: runIds } } },
      { $group: { _id: "$testRunId", count: { $sum: 1 } } },
    ]),
    TestNetworkIssue.aggregate([
      { $match: { testRunId: { $in: runIds } } },
      { $group: { _id: "$testRunId", count: { $sum: 1 } } },
    ]),
  ]);

  const screenshotMap = new Map(screenshotCounts.map((item) => [String(item._id), item.count || 0]));
  const consoleMap = new Map(consoleCounts.map((item) => [String(item._id), item.count || 0]));
  const networkMap = new Map(networkCounts.map((item) => [String(item._id), item.count || 0]));

  return runs.map((r) => ({
    id: r._id,
    name: r.name,
    url: r.url,
    status: r.status,
    errorMessage: r.errorMessage || null,
    createdAt: r.createdAt?.toISOString?.() || r.createdAt,
    finishedAt: r.finishedAt?.toISOString?.() || r.finishedAt || null,
    durationMs: durationMs(r.createdAt?.toISOString?.() || r.createdAt, r.finishedAt?.toISOString?.() || r.finishedAt || null),
    screenshotCount: screenshotMap.get(String(r._id)) || 0,
    consoleErrorCount: consoleMap.get(String(r._id)) || 0,
    networkIssueCount: networkMap.get(String(r._id)) || 0,
    thumbnailPublicPath: thumbMap.get(r._id) || null,
  }));
}

async function getTestRunDetails({ id }) {
  if (!isMongoConnected()) {
    return await getLocalRunById(id);
  }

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
    durationMs: durationMs(run.createdAt?.toISOString?.() || run.createdAt, run.finishedAt?.toISOString?.() || run.finishedAt || null),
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
      thumbnailPublicPath: s.thumbnailPublicPath || null,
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
