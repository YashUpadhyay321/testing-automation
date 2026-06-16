const mongoose = require("mongoose");

const DesignValidationRunSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String },
    websiteUrl: { type: String, required: true },
    sourceType: { type: String, required: true }, // upload | figma
    designImagePath: { type: String }, // for upload
    figmaFileKey: { type: String }, // legacy
    figmaNodeId: { type: String },
    summary: { type: Object }, // { matchPercent }
    analysis: { type: Object }, // OCR / typography / spacing summaries
    aiSummary: { type: Object },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = mongoose.model("DesignValidationRun", DesignValidationRunSchema);
