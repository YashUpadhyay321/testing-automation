const { createApp } = require("./app");

const PORT = process.env.PORT ? Number(process.env.PORT) : 5000;

async function start() {
  const app = await createApp();

  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`WebTestPro server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", err);
  process.exit(1);
});

