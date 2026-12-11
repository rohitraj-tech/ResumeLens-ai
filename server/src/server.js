import { createApp } from './app.js';
import {
  connectDatabaseWithRetry,
  disconnectDatabase,
  isDatabaseReady
} from './config/database.js';
import { loadConfig } from './config/env.js';
import { createLogger } from './config/logger.js';

const config = loadConfig();
const logger = createLogger(config);
const app = createApp({ config, logger, isDatabaseReady });

const stopDatabaseRetries = connectDatabaseWithRetry({
  mongoUri: config.MONGODB_URI,
  logger,
  maxPoolSize: config.MONGODB_POOL_MAX
});

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, environment: config.NODE_ENV }, 'ResumeLens API listening');
});

let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Shutting down gracefully');
  stopDatabaseRetries();
  server.close((error) => {
    if (error) {
      logger.error('HTTP server shutdown failed');
      process.exit(1);
    }
    void app.locals
      .closeResources()
      .then(() => disconnectDatabase())
      .then(() => process.exit(0))
      .catch(() => {
        logger.error('Resource shutdown failed');
        process.exit(1);
      });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
