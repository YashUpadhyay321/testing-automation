const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");

const { connectMongo } = require("./database/mongo");
const testRoutes = require("./routes/testRoutes");
const auditRoutes = require("./routes/auditRoutes");
const designRoutes = require("./routes/designRoutes");

dotenv.config();

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

async function createApp() {
  await connectMongo();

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
  app.use("/api/audit", auditRoutes);
  app.use("/api/design", designRoutes);

  // Basic error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // eslint-disable-next-line no-console
    console.error(err);

    const statusRaw = err?.statusCode ?? err?.status ?? 500;
    const status = Number.isFinite(Number(statusRaw)) ? Number(statusRaw) : 500;

    const fallback = "Internal server error";
    const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";
    const messageFromErr =
      typeof err === "string"
        ? err
        : err?.publicMessage || (err?.message ? err.message : err?.error ? String(err.error) : "");

    const message = isProd ? fallback : messageFromErr || fallback;

    res.status(status).json({ message });
  });

  return app;
}

module.exports = { createApp };
