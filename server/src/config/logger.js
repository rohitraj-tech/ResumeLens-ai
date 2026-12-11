import pino from 'pino';

export function createLogger(config) {
  return pino({
    level: config.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.password',
        'req.body.token',
        'req.body.refreshToken',
        'req.body.apiKey',
        'req.body.resumeText'
      ],
      censor: '[REDACTED]'
    },
    transport:
      config.NODE_ENV === 'development' && config.LOG_PRETTY === true
        ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } }
        : undefined
  });
}
