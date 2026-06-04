const fs = require("fs");
const path = require("path");
const TestRun = require("../models/TestRun");
const TestScreenshot = require("../models/TestScreenshot");
const TestConsoleError = require("../models/TestConsoleError");
const TestNetworkIssue = require("../models/TestNetworkIssue");

function screenshotsRootDir() {
  return path.resolve(process.env.SCREENSHOTS_DIR || "./screenshots");
}

async function deleteTestRunById({ id }) {
  const run = await TestRun.findById(id).lean();
  if (!run) return { deleted: false, reason: "not_found" };

  await Promise.all([
    TestScreenshot.deleteMany({ testRunId: id }),
    TestConsoleError.deleteMany({ testRunId: id }),
    TestNetworkIssue.deleteMany({ testRunId: id }),
    TestRun.deleteOne({ _id: id }),
  ]);

  const runScreenshotDir = path.join(screenshotsRootDir(), id);
  if (fs.existsSync(runScreenshotDir)) {
    fs.rmSync(runScreenshotDir, { recursive: true, force: true });
  }

  return { deleted: true };
}

module.exports = { deleteTestRunById };

