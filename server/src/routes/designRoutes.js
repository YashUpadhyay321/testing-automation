const express = require("express");
const fs = require("fs");
const multer = require("multer");
const path = require("path");
const os = require("os");

const {
  validateWithUpload,
  validateWithFigma,
} = require("../controllers/designValidationController");
const { getDesignHistory, getDesignRunById } = require("../controllers/designReadController");

const router = express.Router();
const uploadDir = path.join(os.tmpdir(), "webtestpro_uploads");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
});

// multipart/form-data:
// - designImage: png/jpg
// - websiteUrl: string
// - name?: string
router.post("/validate-upload", upload.single("designImage"), validateWithUpload);

// JSON body (optional flow)
router.post("/validate-figma", validateWithFigma);

// GET /api/design/history
router.get("/history", getDesignHistory);

// GET /api/design/:id
router.get("/:id", getDesignRunById);

module.exports = router;
