const express = require("express");
const {
  runPerformanceAudit,
  runAccessibilityAudit,
  runSeoAudit,
  runAuditSuite,
  getAuditSuiteHistory,
  getAuditSuiteById,
  deleteAuditSuiteById,
  getAuditHistory,
  getAuditById,
} = require("../controllers/auditController");

const router = express.Router();

router.post("/performance", runPerformanceAudit);
router.post("/accessibility", runAccessibilityAudit);
router.post("/seo", runSeoAudit);

router.post("/suite", runAuditSuite);
router.get("/suite/history", getAuditSuiteHistory);
router.get("/suite/:id", getAuditSuiteById);
router.delete("/suite/:id", deleteAuditSuiteById);

router.get("/history", getAuditHistory);
router.get("/:id", getAuditById);

module.exports = router;
