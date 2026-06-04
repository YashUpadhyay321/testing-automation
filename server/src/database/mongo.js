const mongoose = require("mongoose");
const dns = require("dns");

let connected = false;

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
  if (connected) return;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Missing MONGODB_URI (MongoDB Atlas connection string)");
  }

  configureDnsFromEnv();

  // Keep it beginner-friendly + production safe defaults.
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15_000,
  });

  connected = true;
}

module.exports = { connectMongo };
