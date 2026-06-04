const mongoose = require("mongoose");

const TestNetworkIssueSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    testRunId: { type: String, required: true, index: true },
    browser: { type: String, required: true },
    category: { type: String, required: true }, // failed | http_error | slow
    url: { type: String, required: true },
    method: { type: String },
    status: { type: Number },
    failure: { type: String },
    durationMs: { type: Number },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = mongoose.model("TestNetworkIssue", TestNetworkIssueSchema);

