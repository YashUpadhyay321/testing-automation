const express = require("express");
const { startTest, deleteTest } = require("../controllers/testController");
const { getHistory, getRunById } = require("../controllers/testReadController");

const router = express.Router();

// POST /api/test/start
router.post("/start", startTest);

// GET /api/test/history
router.get("/history", getHistory);

// GET /api/test/:id
router.get("/:id", getRunById);

// DELETE /api/test/:id
router.delete("/:id", deleteTest);

module.exports = router;
