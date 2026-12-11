import { AppError } from '../shared/errors/AppError.js';

export function requireAuth(authService) {
  return async (req, _res, next) => {
    // Multiple feature routers can inspect one request; reuse the verified session.
    if (req.auth?.user?.id && req.auth?.sessionId) return next();
    if (!req.cookies?.resumelens_session)
      return next(
        new AppError('Please sign in to continue.', { statusCode: 401, code: 'UNAUTHENTICATED' })
      );
    try {
      req.auth = await authService.authenticate(req.cookies.resumelens_session);
      next();
    } catch (error) {
      next(error);
    }
  };
}

// Pass the owner from the authenticated server-side resource, never from request input.
export function requireOwnership(ownerId, authenticatedUserId) {
  if (String(ownerId) !== String(authenticatedUserId))
    throw new AppError('Resource not found.', { statusCode: 404, code: 'NOT_FOUND' });
}
