import app from "./app";
import { logger } from "./lib/logger";
import { initTables, initSettings, initReviews } from "./routes/index.js";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  try {
    await initTables();
    await initSettings();
    initReviews();
    logger.info("Initial data setup complete");
  } catch (e) {
    logger.warn({ err: e }, "Initial data setup failed (may already exist)");
  }
});
