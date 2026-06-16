const { createTestRun } = require("../services/testService");
const { deleteTestRunById } = require("../services/testDeleteService");
const { normalizeHttpUrl } = require("../utils/normalizeUrl");
const dns = require("dns").promises;
const net = require("net");

function isLocalHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || net.isIP(host);
}

async function assertResolvableUrl(finalUrl) {
  const hostname = new URL(finalUrl).hostname;
  if (isLocalHost(hostname)) return;

  try {
    await dns.lookup(hostname);
  } catch (err) {
    const code = String(err?.code || "").toUpperCase();
    if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "SERVFAIL") {
      const friendly = `The hostname "${hostname}" could not be resolved. Please check the spelling or try a different URL.`;
      const error = new Error(friendly);
      error.statusCode = 400;
      error.publicMessage = friendly;
      throw error;
    }
    throw err;
  }
}

// POST /api/test/start
// Body: { name?: string, url: string, options?: { browsers?: string[], viewports?: string[] } }
async function startTest(req, res, next) {
  try {
    const { name, url, options } = req.body || {};

    if (!url || typeof url !== "string") {
      return res.status(400).json({ message: "url is required" });
    }

    // Accept both "https://example.com" and "example.com"
    const finalUrl = normalizeHttpUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid URL" });

    await assertResolvableUrl(finalUrl);

    const testRun = await createTestRun({
      name: typeof name === "string" ? name.trim() : "",
      url: finalUrl,
      options,
    });
    // Step 2 runs synchronously and returns screenshots.
    return res.status(200).json(testRun);
  } catch (err) {
    return next(err);
  }
}

// POST /api/test/auth-start
async function startAuthTest(req, res, next) {
  try {
    const {
      name,
      authMode,
      loginUrl,
      targetUrl,
      username,
      password,
      usernameSelector,
      passwordSelector,
      submitSelector,
      googleButtonSelector,
      googleEmailSelector,
      googlePasswordSelector,
      googleNextSelector,
      loginViewport,
      reuseSession,
      saveSession,
      options,
    } = req.body || {};

    if (!loginUrl || typeof loginUrl !== "string") return res.status(400).json({ message: "loginUrl is required" });
    if (!targetUrl || typeof targetUrl !== "string") return res.status(400).json({ message: "targetUrl is required" });
    const manualMode = authMode === "manual";
    if (!manualMode && (!username || typeof username !== "string")) return res.status(400).json({ message: "username is required" });
    if (!manualMode && (!password || typeof password !== "string")) return res.status(400).json({ message: "password is required" });
    const finalLoginUrl = normalizeHttpUrl(loginUrl);
    const finalTargetUrl = normalizeHttpUrl(targetUrl);
    if (!finalLoginUrl) return res.status(400).json({ message: "loginUrl must be a valid URL" });
    if (!finalTargetUrl) return res.status(400).json({ message: "targetUrl must be a valid URL" });

    await assertResolvableUrl(finalLoginUrl);
    await assertResolvableUrl(finalTargetUrl);

    const testRun = await createTestRun({
      name: typeof name === "string" ? name.trim() : "",
      url: finalTargetUrl,
      options: {
        ...options,
        auth: {
          provider: authMode === "google" ? "google" : "form",
          manual: manualMode,
          loginUrl: finalLoginUrl,
          targetUrl: finalTargetUrl,
          username: manualMode ? "" : username,
          password: manualMode ? "" : password,
          usernameSelector: typeof usernameSelector === "string" ? usernameSelector : "",
          passwordSelector: typeof passwordSelector === "string" ? passwordSelector : "",
          submitSelector: typeof submitSelector === "string" ? submitSelector : "",
          googleButtonSelector: typeof googleButtonSelector === "string" ? googleButtonSelector : "",
          googleEmailSelector: typeof googleEmailSelector === "string" ? googleEmailSelector : "",
          googlePasswordSelector: typeof googlePasswordSelector === "string" ? googlePasswordSelector : "",
          googleNextSelector: typeof googleNextSelector === "string" ? googleNextSelector : "",
          loginViewport: typeof loginViewport === "string" ? loginViewport : "",
          reuseSession: Boolean(reuseSession),
          saveSession: Boolean(saveSession),
        },
      },
    });

    return res.status(200).json(testRun);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/test/:id
async function deleteTest(req, res, next) {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ message: "id is required" });

    const result = await deleteTestRunById({ id });
    if (!result.deleted) return res.status(404).json({ message: "Not found" });

    return res.status(200).json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = { startTest, startAuthTest, deleteTest };
