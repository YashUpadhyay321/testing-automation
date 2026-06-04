const mongoose = require("mongoose");

const TestRunSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // keep uuid string ids for client compatibility
    name: { type: String },
    url: { type: String, required: true },
    status: { type: String, required: true }, // queued | running | completed | failed
    createdAt: { type: Date, required: true },
    finishedAt: { type: Date },
    options: { type: Object }, // resolved options JSON
    errorMessage: { type: String },
  },
  { versionKey: false }
);

module.exports = mongoose.model("TestRun", TestRunSchema);
