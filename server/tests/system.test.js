import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createLogger } from '../src/config/logger.js';
import pino from 'pino';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const config = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/resumelens_test',
  CORS_ORIGIN: ['http://localhost:5173'],
  REQUEST_BODY_LIMIT: '1mb',
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX: 100,
  LOG_LEVEL: 'silent',
  TRUST_PROXY: false
};

const logger = createLogger(config);

describe('system endpoints', () => {
  it('reports liveness without a database dependency', async () => {
    const app = createApp({ config, logger, isDatabaseReady: () => false });

    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.headers).toHaveProperty('x-request-id');
  });
  it('serves the SPA on browser routes without swallowing missing API or asset paths', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'resumelens-static-test-'));
    try {
      await writeFile(
        path.join(directory, 'index.html'),
        '<html><body>synthetic app</body></html>'
      );
      await writeFile(path.join(directory, 'asset.js'), 'synthetic asset');
      const app = createApp({
        config: { ...config, SERVE_CLIENT: true },
        logger,
        clientDirectory: directory
      });
      expect((await request(app).get('/app/analysis').set('Accept', 'text/html')).text).toContain(
        'synthetic app'
      );
      expect((await request(app).get('/asset.js')).text).toContain('synthetic asset');
      const unknownApi = await request(app).get('/api/v1/not-a-route').set('Accept', 'text/html');
      expect([401, 404]).toContain(unknownApi.status);
      expect(unknownApi.headers['content-type']).toContain('application/json');
      expect((await request(app).get('/missing.js').set('Accept', 'text/html')).status).toBe(404);
      expect((await request(app).post('/app/analysis')).status).toBe(404);
    } finally {
      await Promise.allSettled([
        unlink(path.join(directory, 'index.html')),
        unlink(path.join(directory, 'asset.js'))
      ]);
      await rmdir(directory);
    }
  });

  it('reports readiness only when MongoDB is connected', async () => {
    const unavailableApp = createApp({ config, logger, isDatabaseReady: () => false });
    const readyApp = createApp({ config, logger, isDatabaseReady: () => true });

    await expect(request(unavailableApp).get('/api/v1/readiness')).resolves.toMatchObject({
      status: 503
    });
    await expect(request(readyApp).get('/api/v1/readiness')).resolves.toMatchObject({
      status: 200
    });
  });

  it('only permits configured CORS origins', async () => {
    const app = createApp({ config, logger, isDatabaseReady: () => true });
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    const rejected = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(rejected.status).toBe(403);
  });
  it('does not log query strings, cookies or untrusted request IDs', async () => {
    const lines = [];
    const capture = pino({ level: 'info' }, { write: (line) => lines.push(line) });
    const app = createApp({ config, logger: capture, isDatabaseReady: () => true });
    const response = await request(app)
      .get('/api/v1/health?token=synthetic-secret-query')
      .set('Cookie', 'session=synthetic-secret-cookie')
      .set('X-Request-Id', 'synthetic-secret');
    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).not.toBe('synthetic-secret');
    const missing = await request(app).get('/synthetic-secret-path?token=synthetic-secret-query');
    expect(missing.status).toBe(404);
    expect(JSON.stringify(missing.body)).not.toContain('synthetic-secret');
    expect(lines.join('')).not.toContain('synthetic-secret');
  });
});
