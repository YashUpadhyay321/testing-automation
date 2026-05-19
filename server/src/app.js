const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");

const { initDatabase } = require("./database/db");
const testRoutes = require("./routes/testRoutes");

dotenv.config();

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

async function createApp() {
  await initDatabase();

  const app = express();

  const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  const screenshotsDir = process.env.SCREENSHOTS_DIR || "./screenshots";

  ensureDir(path.resolve(screenshotsDir));

  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(morgan("dev"));

  // Serve screenshots so the client can display them
  app.use("/screenshots", express.static(path.resolve(screenshotsDir)));

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, name: "WebTestPro API" });
  });

  app.use("/api/test", testRoutes);

  // Basic error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ message: "Internal server error" });
  });

  return app;
}

module.exports = { createApp };

