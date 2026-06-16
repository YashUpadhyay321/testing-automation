const mongoose = require("mongoose");
const dns = require("dns");

let connected = false;
let available = false;

function configureDnsFromEnv() {
  // Optional project-scoped DNS override for environments where SRV lookups fail
  // due to ISP/router DNS issues.
  //
  // Example:
  // DNS_SERVERS=1.1.1.1,1.0.0.1
  // DNS_RESULT_ORDER=ipv4first
  const serversRaw = process.env.DNS_SERVERS;
  if (serversRaw) {
    const servers = serversRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (servers.length) dns.setServers(servers);
  }

  const order = process.env.DNS_RESULT_ORDER;
  if (order) dns.setDefaultResultOrder(order); // e.g. ipv4first
}

async function connectMongo() {
  if (connected) return true;

  const uri = process.env.MONGODB_URI;
  const enabled = String(process.env.ENABLE_MONGODB || "").toLowerCase();
  const mongoEnabled = enabled === "1" || enabled === "true" || enabled === "yes";

  if (!uri || !mongoEnabled) {
    available = false;
    return false;
  }

  configureDnsFromEnv();

  // Keep it beginner-friendly + production safe defaults.
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15_000,
    });
    connected = true;
    available = true;
    return true;
  } catch (err) {
    available = false;
    // eslint-disable-next-line no-console
    console.warn("[Mongo] Connection unavailable, falling back to local storage:", err?.message || err);
    return false;
  }
}

function isMongoConnected() {
  return available && mongoose.connection.readyState === 1;
}

module.exports = { connectMongo, isMongoConnected };
