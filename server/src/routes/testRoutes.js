const express = require("express");
const { startTest } = require("../controllers/testController");

const router = express.Router();

// POST /api/test/start
router.post("/start", startTest);

module.exports = router;

