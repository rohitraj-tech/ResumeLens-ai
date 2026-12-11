import { ZodError } from 'zod';
import { AppError } from '../shared/errors/AppError.js';

export function errorHandler(logger) {
  return (error, req, res, _next) => {
    const appError = normalizeError(error);
    const statusCode = appError.statusCode || 500;

    if (statusCode >= 500) {
      logger.error(
        {
          errorType: error?.name || 'Error',
          errorLocation: error?.stack?.match(/server[\\/]src[\\/][^():\r\n]+:\d+:\d+/)?.[0],
          requestId: req.id,
          route: req.route?.path || 'unmatched',
          code: appError.code
        },
        'Unhandled request error'
      );
    } else {
      logger.warn(
        { requestId: req.id, route: req.route?.path || 'unmatched', code: appError.code },
        appError.message
      );
    }

    res.status(statusCode).json({
      error: {
        code: appError.code || 'INTERNAL_ERROR',
        message: appError.message,
        ...(appError.details ? { details: appError.details } : {}),
        requestId: req.id
      }
    });
  };
}

function normalizeError(error) {
  if (error instanceof AppError) return error;
  if (
    ['MongoNetworkError', 'MongoServerSelectionError', 'MongooseServerSelectionError'].includes(
      error?.name
    )
  ) {
    return new AppError('The database is temporarily unavailable. Please retry.', {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE'
    });
  }
  if (error instanceof ZodError) {
    return new AppError('Validation failed.', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: error.flatten()
    });
  }
  if (error.type === 'entity.too.large') {
    return new AppError('Request body is too large.', {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE'
    });
  }
  return new AppError('An unexpected error occurred.');
}
