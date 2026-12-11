import { AppError } from '../shared/errors/AppError.js';

export function requireCsrf(config) {
  return (req, _res, next) => {
    if (!config.CORS_ORIGIN.includes(req.get('origin')) || req.get('x-csrf-protection') !== '1') {
      return next(
        new AppError('Request origin or CSRF header is invalid.', {
          statusCode: 403,
          code: 'CSRF_REJECTED'
        })
      );
    }
    next();
  };
}
