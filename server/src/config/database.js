import mongoose from 'mongoose';

let databaseListenersRegistered = false;

export function isDatabaseReady() {
  return mongoose.connection.readyState === 1;
}

export async function connectDatabase({ mongoUri, logger, maxPoolSize = 10 }) {
  registerDatabaseListeners(logger);

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5_000,
    maxPoolSize,
    minPoolSize: Math.min(2, maxPoolSize)
  });
}

export function connectDatabaseWithRetry({
  mongoUri,
  logger,
  maxPoolSize = 10,
  retryDelayMs = 5_000
}) {
  let stopped = false;
  let retryTimer;

  const attemptConnection = async () => {
    if (stopped || isDatabaseReady()) return;

    try {
      await connectDatabase({ mongoUri, logger, maxPoolSize });
    } catch (error) {
      logger.error(
        { errorType: error?.name || 'Error', retryDelayMs },
        'MongoDB connection failed; retrying'
      );
      retryTimer = setTimeout(attemptConnection, retryDelayMs);
    }
  };

  void attemptConnection();

  return () => {
    stopped = true;
    clearTimeout(retryTimer);
  };
}

function registerDatabaseListeners(logger) {
  if (databaseListenersRegistered) return;
  databaseListenersRegistered = true;

  mongoose.connection.on('error', (error) =>
    logger.error({ errorType: error?.name || 'Error' }, 'MongoDB connection error')
  );
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
