const mongoose = require("mongoose");

const TestScreenshotSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    testRunId: { type: String, required: true, index: true },
    browser: { type: String, required: true },
    viewportLabel: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    publicPath: { type: String, required: true },
    thumbnailPublicPath: { type: String, default: null },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = mongoose.model("TestScreenshot", TestScreenshotSchema);
