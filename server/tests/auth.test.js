import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, it, expect, vi } from 'vitest';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { createAuthService } from '../src/modules/auth/auth.service.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requireAuth, requireOwnership } from '../src/middleware/auth.js';

const config = {
  NODE_ENV: 'test',
  CORS_ORIGIN: ['http://localhost:5173'],
  JWT_SECRET: 'test-secret-at-least-thirty-two-characters',
  SESSION_TTL_HOURS: 1
};
const valid = {
  name: 'Synthetic User',
  email: 'synthetic@example.test',
  password: 'valid-password'
};
const origin = 'http://localhost:5173';
const logger = { error: vi.fn(), warn: vi.fn() };
function appFor(service) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/auth', createAuthRouter({ config, service }));
  app.use(errorHandler(logger));
  return app;
}

describe('authentication protections', () => {
  it('rejects requests without CSRF origin and header', async () => {
    const service = { register: vi.fn() };
    expect((await request(appFor(service)).post('/auth/register').send(valid)).status).toBe(403);
    expect(
      (
        await request(appFor(service))
          .post('/auth/register')
          .set('Origin', 'https://evil.test')
          .set('X-CSRF-Protection', '1')
          .send(valid)
      ).status
    ).toBe(403);
    expect(service.register).not.toHaveBeenCalled();
  });
  it('limits repeated registrations by the same client', async () => {
    const service = {
      register: vi.fn().mockResolvedValue({ token: 'synthetic-token', user: { name: 'Synthetic' } })
    };
    const app = appFor(service);
    for (let attempt = 0; attempt < 10; attempt++) {
      expect(
        (
          await request(app)
            .post('/auth/register')
            .set('Origin', origin)
            .set('X-CSRF-Protection', '1')
            .send(valid)
        ).status
      ).toBe(201);
    }
    expect(
      (
        await request(app)
          .post('/auth/register')
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send(valid)
      ).status
    ).toBe(429);
    expect(service.register).toHaveBeenCalledTimes(10);
  });
  it('uses secure, HTTP-only and strict cookies in production', async () => {
    const service = {
      register: vi.fn().mockResolvedValue({ token: 'synthetic-token', user: { name: 'Synthetic' } })
    };
    const app = express();
    app.use(express.json());
    app.use('/auth', createAuthRouter({ config: { ...config, NODE_ENV: 'production' }, service }));
    app.use(errorHandler(logger));
    const response = await request(app)
      .post('/auth/register')
      .set('Origin', origin)
      .set('X-CSRF-Protection', '1')
      .send(valid);
    expect(response.status).toBe(201);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(response.headers['set-cookie'][0]).toMatch(/Secure/);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/);
  });
  it('rejects unauthenticated session access', async () => {
    expect((await request(appFor({})).get('/auth/session')).status).toBe(401);
  });
  it('reports a signed-out status without changing the protected session contract', async () => {
    const response = await request(appFor({})).get('/auth/session/status');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: null });
  });
  it('propagates database failures without disclosing details', async () => {
    const service = { register: vi.fn().mockRejectedValue(new Error('database secret')) };
    const response = await request(appFor(service))
      .post('/auth/register')
      .set('Origin', origin)
      .set('X-CSRF-Protection', '1')
      .send(valid);
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('database secret');
  });
  it('reports a database connectivity failure without exposing its details', async () => {
    const failure = new Error('synthetic-secret-connection');
    failure.name = 'MongoNetworkError';
    const service = { register: vi.fn().mockRejectedValue(failure) };
    const response = await request(appFor(service))
      .post('/auth/register')
      .set('Origin', origin)
      .set('X-CSRF-Protection', '1')
      .send(valid);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(JSON.stringify(response.body)).not.toContain('synthetic-secret');
  });
  it('returns a conflict for duplicate email', async () => {
    const users = { create: vi.fn().mockRejectedValue({ code: 11000 }) };
    const service = createAuthService({ config, users, sessions: {} });
    await expect(service.register(valid)).rejects.toMatchObject({
      statusCode: 409,
      code: 'EMAIL_TAKEN'
    });
  });
  it('rejects invalid credentials', async () => {
    const users = { findOne: () => ({ select: async () => null }) };
    await expect(
      createAuthService({ config, users, sessions: {} }).login(valid)
    ).rejects.toMatchObject({ statusCode: 401 });
  });
  it('rejects expired tokens without querying the database', async () => {
    const sessions = { findOne: vi.fn() };
    const service = createAuthService({ config, users: {}, sessions });
    const token = jwt.sign({ sid: '507f1f77bcf86cd799439011' }, config.JWT_SECRET, {
      subject: '507f1f77bcf86cd799439012',
      expiresIn: -1
    });
    await expect(service.authenticate(token)).rejects.toMatchObject({ statusCode: 401 });
    expect(sessions.findOne).not.toHaveBeenCalled();
  });
  it('rejects a revoked session even when its token is valid', async () => {
    const sessions = { findOne: vi.fn().mockResolvedValue(null) };
    const service = createAuthService({ config, users: {}, sessions });
    const token = jwt.sign({ sid: '507f1f77bcf86cd799439011' }, config.JWT_SECRET, {
      subject: '507f1f77bcf86cd799439012',
      expiresIn: 60
    });
    await expect(service.authenticate(token)).rejects.toMatchObject({ statusCode: 401 });
  });
  it('rejects an old session after the credential version changes even if the session still exists', async () => {
    const sessions = { findOne: vi.fn().mockResolvedValue({ credentialVersion: 0 }) };
    const users = {
      findById: vi.fn().mockResolvedValue({ _id: '507f1f77bcf86cd799439012', credentialVersion: 1 })
    };
    const service = createAuthService({ config, users, sessions });
    const token = jwt.sign({ sid: '507f1f77bcf86cd799439011' }, config.JWT_SECRET, {
      subject: '507f1f77bcf86cd799439012',
      expiresIn: 60
    });
    await expect(service.authenticate(token)).rejects.toMatchObject({ statusCode: 401 });
  });
  it('rejects access to another user’s resource', () => {
    expect(() => requireOwnership('owner', 'other')).toThrow();
    expect(() => requireOwnership('owner', 'owner')).not.toThrow();
  });
  it('reuses a session already verified within the same request', async () => {
    const authenticate = vi.fn().mockResolvedValue({ user: { id: 'owner' }, sessionId: 'session' });
    const app = express();
    app.use(cookieParser());
    app.use(requireAuth({ authenticate }));
    app.use(requireAuth({ authenticate }));
    app.get('/', (_req, res) => res.sendStatus(204));
    expect((await request(app).get('/').set('Cookie', 'resumelens_session=synthetic')).status).toBe(
      204
    );
    expect(authenticate).toHaveBeenCalledTimes(1);
  });
});
