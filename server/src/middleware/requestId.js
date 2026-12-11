import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  // A client-provided ID can contain secrets or impersonate another request.
  req.id = randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
}
