import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import cookieParser from 'cookie-parser';
import { loadConfig } from './config/env.js';
import { createLogger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { requestId } from './middleware/requestId.js';
import { createSystemRouter } from './modules/system/system.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createDocumentRouter } from './modules/documents/document.routes.js';
import { createAnalysisRouter } from './modules/analysis/analysis.routes.js';
import { createVersionsRouter } from './modules/versions/versions.routes.js';
import { createSkillsRouter } from './modules/skills/skills.routes.js';
import { createImprovementsRouter } from './modules/improvements/improvements.routes.js';
import { createLabRouter } from './modules/lab/lab.routes.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createAccountRouter } from './modules/account/account.routes.js';
import { createJobRouter } from './modules/analysis/job.routes.js';
import { createOpportunitiesRouter } from './modules/opportunities/opportunities.routes.js';
import { AppError } from './shared/errors/AppError.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function createApp({
  config = loadConfig(),
  logger = createLogger(config),
  isDatabaseReady = () => false,
  clientDirectory = fileURLToPath(new URL('../../client/dist/', import.meta.url))
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customProps: (req) => ({ requestId: req.id }),
      wrapSerializers: false,
      serializers: {
        req: (req) => ({ id: req.id, method: req.method }),
        res: (res) => ({ statusCode: res.statusCode }),
        err: (error) => ({ type: error?.name || 'Error' })
      }
    })
  );
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.CORS_ORIGIN.includes(origin)) return callback(null, true);
        return callback(
          new AppError('Origin is not allowed by CORS.', {
            statusCode: 403,
            code: 'CORS_ORIGIN_DENIED'
          })
        );
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Protection'],
      maxAge: 86_400
    })
  );
  app.use(express.json({ limit: config.REQUEST_BODY_LIMIT }));
  app.use(cookieParser());
  app.use(express.urlencoded({ extended: false, limit: config.REQUEST_BODY_LIMIT }));
  app.use(
    '/api',
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' }
      }
    })
  );
  app.use('/api/v1', createSystemRouter({ isDatabaseReady }));
  app.use('/api/v1/auth', createAuthRouter({ config }));
  app.use('/api/v1', createDocumentRouter({ config }));
  app.use('/api/v1', createAnalysisRouter({ config }));
  app.use('/api/v1', createVersionsRouter({ config }));
  app.use('/api/v1', createSkillsRouter({ config }));
  app.use('/api/v1', createImprovementsRouter({ config }));
  app.use('/api/v1', createOpportunitiesRouter({ config }));
  app.use('/api/v1', createLabRouter({ config }));
  app.use('/api/v1', createReportsRouter({ config }));
  app.use('/api/v1', createAccountRouter({ config }));
  const jobs = createJobRouter({ config });
  app.use('/api/v1', jobs);
  app.locals.closeResources = () => jobs.closeResources();
  if (config.SERVE_CLIENT) {
    app.use(express.static(clientDirectory, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api') ||
        path.extname(req.path) ||
        !req.accepts('html')
      )
        return next();
      return res.sendFile(path.join(clientDirectory, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }
  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
