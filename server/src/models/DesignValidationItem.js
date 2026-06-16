const mongoose = require("mongoose");

const DesignValidationItemSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    runId: { type: String, required: true, index: true },
    browser: { type: String, required: true },
    viewportLabel: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    designImagePath: { type: String, required: true },
    websiteImagePath: { type: String, required: true },
    diffImagePath: { type: String, required: true },
    mismatchPercent: { type: Number, required: true },
    matchPercent: { type: Number, required: true },
    boxes: { type: Array, default: [] },
    issues: { type: Array, default: [] },
    analysis: { type: Object }, // OCR/text matching details
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = mongoose.model("DesignValidationItem", DesignValidationItemSchema);
