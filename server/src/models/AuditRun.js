const mongoose = require("mongoose");

const AuditRunSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    type: { type: String, required: true }, // performance | accessibility | seo
    name: { type: String },
    url: { type: String, required: true },
    browser: { type: String },
    viewportLabel: { type: String },
    width: { type: Number },
    height: { type: Number },
    score: { type: Number }, // 0..1
    summary: { type: Object, required: true },
    raw: { type: Object, required: true },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

AuditRunSchema.index({ type: 1, createdAt: -1 });

module.exports = mongoose.model("AuditRun", AuditRunSchema);

