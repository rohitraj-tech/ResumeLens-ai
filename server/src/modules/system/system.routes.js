import { Router } from 'express';
import { getHealthStatus, getReadinessStatus } from './system.service.js';

export function createSystemRouter({ isDatabaseReady }) {
  const router = Router();

  router.get('/health', (_req, res) => res.status(200).json(getHealthStatus()));
  router.get('/readiness', (_req, res) => {
    const readiness = getReadinessStatus(isDatabaseReady());
    res.status(readiness.status === 'ready' ? 200 : 503).json(readiness);
  });

  return router;
}
