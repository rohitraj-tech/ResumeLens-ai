import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createAuthService } from './auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { AppError } from '../../shared/errors/AppError.js';

const credentials = {
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes.')
};
const registrationSchema = z
  .object({ ...credentials, name: z.string().trim().min(1).max(80) })
  .strict();
const loginSchema = z.object(credentials).strict();
const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again later.' }
    }
  });

export function createAuthRouter({ config, service = createAuthService({ config }) }) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const cookieOptions = {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: config.SESSION_TTL_HOURS * 3600000
  };
  const csrf = requireCsrf(config);
  router.post('/register', limiter(10), csrf, async (req, res) => {
    const result = await service.register(registrationSchema.parse(req.body));
    res
      .cookie('resumelens_session', result.token, cookieOptions)
      .status(201)
      .json({ user: result.user });
  });
  router.post('/login', limiter(20), csrf, async (req, res) => {
    const result = await service.login(loginSchema.parse(req.body));
    res.cookie('resumelens_session', result.token, cookieOptions).json({ user: result.user });
  });
  router.get('/session/status', async (req, res) => {
    const token = req.cookies?.resumelens_session;
    if (!token) return res.json({ user: null });
    try {
      return res.json({ user: (await service.authenticate(token)).user });
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 401) return res.json({ user: null });
      throw error;
    }
  });
  router.get('/session', requireAuth(service), (req, res) => res.json({ user: req.auth.user }));
  router.post('/logout', csrf, requireAuth(service), async (req, res) => {
    await service.logout(req.auth.sessionId);
    res.clearCookie('resumelens_session', { ...cookieOptions, maxAge: undefined });
    res.status(204).end();
  });
  return router;
}
