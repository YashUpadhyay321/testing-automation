const mongoose = require("mongoose");

const TestConsoleErrorSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    testRunId: { type: String, required: true, index: true },
    browser: { type: String, required: true },
    type: { type: String, required: true }, // console | pageerror
    message: { type: String, required: true },
    url: { type: String },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = mongoose.model("TestConsoleError", TestConsoleErrorSchema);

