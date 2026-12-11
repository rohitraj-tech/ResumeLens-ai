export function getHealthStatus() {
  return {
    status: 'ok',
    timestamp: new Date().toISOString()
  };
}

export function getReadinessStatus(isDatabaseReady) {
  return {
    status: isDatabaseReady ? 'ready' : 'not_ready',
    checks: { database: isDatabaseReady ? 'up' : 'down' },
    timestamp: new Date().toISOString()
  };
}
