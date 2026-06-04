const mongoose = require("mongoose");

const AuditSuiteSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String },
    url: { type: String, required: true },
    performanceAuditId: { type: String },
    seoAuditId: { type: String },
    accessibilityAuditId: { type: String },
    summary: { type: Object, default: {} }, // { scores: { performance, seo, accessibility }, averageScore }
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);

AuditSuiteSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AuditSuite", AuditSuiteSchema);

