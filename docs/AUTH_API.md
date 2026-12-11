# Authentication API

All endpoints are under `/api/v1/auth`. Responses containing account data use `Cache-Control: no-store` and never include password hashes. Authentication uses the `resumelens_session` HTTP-only, SameSite=Strict cookie. In production the cookie also requires HTTPS. Session records expire after `SESSION_TTL_HOURS` and are checked on every authenticated request; logout deletes the current record. MongoDB TTL cleanup is asynchronous, so the application also checks the expiration timestamp itself.

| Method and path       | Body                                                                            | Success                                                                |
| --------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `POST /register`      | `{ "name": "Synthetic User", "email": "user@example.test", "password": "..." }` | `201` and `{ "user": { "id", "name", "email" } }` plus cookie          |
| `POST /login`         | `{ "email": "user@example.test", "password": "..." }`                           | `200` and the same user shape plus cookie                              |
| `GET /session`        | None                                                                            | `200` and the user shape; `401` when missing, expired, or revoked      |
| `GET /session/status` | None                                                                            | `200` and `{ "user": null }` when signed out; otherwise the user shape |
| `POST /logout`        | `{}`                                                                            | `204`, revokes the current session and clears the cookie               |

All POST requests require `Origin` matching an entry in `CORS_ORIGIN`, `X-CSRF-Protection: 1`, and JSON content. Requests from browsers at other origins are rejected. The frontend uses same-origin cookies; deploy the built frontend and API behind the same HTTPS origin in production and set `CORS_ORIGIN` to that exact origin. Development uses the Vite proxy. Credentials must not be placed in URLs or logs.

Names are 1–80 characters, email is normalized to lowercase, and passwords must be at least 8 characters and at most 72 UTF-8 bytes (bcrypt's limit). Invalid input returns `400`; duplicate email returns `409`; invalid credentials return `401`; origin/CSRF failures return `403`; excessive attempts return `429`. Errors use `{ "error": { "code", "message", "requestId" } }`.

Set a unique cryptographically random `JWT_SECRET` of at least 32 characters in the root `.env`; never deploy the example value. Set `NODE_ENV=production`, use HTTPS, protect MongoDB, and configure `TRUST_PROXY` only for a trusted reverse proxy. Registration and login limits currently use process-local memory and are not shared across multiple instances; use a shared rate-limit store before scaling horizontally. Existing sessions are invalidated if the signing secret changes. A password change atomically advances a credential version, invalidating older sessions even if later cleanup fails; preserving the current session is a separate write and, if interrupted, requires signing in again.

Resource modules must apply `requireAuth` and filter MongoDB queries by `req.auth.user.id`. `requireOwnership` is available for resources already loaded from trusted storage. Never take the authenticated user identity from a request body or URL.
