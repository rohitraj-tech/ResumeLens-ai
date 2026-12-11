import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Session } from '../auth/auth.models.js';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { AppError } from '../../shared/errors/AppError.js';
import { clearSuggestionCaches } from '../improvements/suggestion-cache.js';

const password = z
  .string()
  .min(8)
  .max(72)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72);
export function createAccountRouter({ config }) {
  const router = Router();
  router.use('/account', requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.patch('/account/profile', requireCsrf(config), async (req, res) => {
    const data = z
      .object({ name: z.string().trim().min(1).max(80) })
      .strict()
      .parse(req.body);
    const user = await User.findByIdAndUpdate(req.auth.user.id, data, {
      new: true,
      runValidators: true
    });
    if (!user) throw new AppError('Account not found.', { statusCode: 404, code: 'NOT_FOUND' });
    res.json({ user: { id: String(user._id), name: user.name, email: user.email } });
  });
  router.post(
    '/account/password',
    requireCsrf(config),
    rateLimit({ windowMs: 900000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }),
    async (req, res) => {
      const data = z
        .object({ currentPassword: password, newPassword: password })
        .strict()
        .parse(req.body);
      const user = await User.findById(req.auth.user.id).select('+passwordHash');
      if (!user || !(await bcrypt.compare(data.currentPassword, user.passwordHash)))
        throw new AppError('Current password is incorrect.', {
          statusCode: 400,
          code: 'INVALID_PASSWORD'
        });
      const nextHash = await bcrypt.hash(data.newPassword, 12);
      const updated = await User.findOneAndUpdate(
        { _id: user._id, passwordHash: user.passwordHash },
        { $set: { passwordHash: nextHash }, $inc: { credentialVersion: 1 } },
        { returnDocument: 'after' }
      );
      if (!updated)
        throw new AppError('Password changed concurrently. Please try again.', {
          statusCode: 409,
          code: 'PASSWORD_CONFLICT'
        });
      // Incrementing the user's version invalidates every old session atomically.
      // Preserve only this session; failure leaves it safely invalidated and requires login.
      await Session.updateOne(
        { _id: req.auth.sessionId, userId: user._id },
        { $set: { credentialVersion: updated.credentialVersion } }
      );
      await Session.deleteMany({ userId: user._id, _id: { $ne: req.auth.sessionId } });
      res.status(204).end();
    }
  );
  router.post('/account/sessions/revoke-others', requireCsrf(config), async (req, res) => {
    await Session.deleteMany({ userId: req.auth.user.id, _id: { $ne: req.auth.sessionId } });
    res.status(204).end();
  });
  router.post('/account/cache/clear', requireCsrf(config), async (req, res) => {
    const user = await User.findByIdAndUpdate(
      req.auth.user.id,
      { $inc: { cacheGeneration: 1 } },
      { new: true }
    ).select('cacheGeneration');
    if (!user) throw new AppError('Account not found.', { statusCode: 404, code: 'NOT_FOUND' });
    await clearSuggestionCaches(user._id, user.cacheGeneration);
    res.status(204).end();
  });
  return router;
}
