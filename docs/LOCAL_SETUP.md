# Local setup and historical verification

For the current Compose and native profiles, prerequisites and limitations, use [DEPLOYMENT_PROFILES.md](DEPLOYMENT_PROFILES.md). The Phase 1 observations below are historical.

## Prerequisites

- Node.js 22.12 or newer in the 22 LTS line, Node.js 24, or Node.js 26+; npm 10+.
- MongoDB Community locally, **or** Docker Desktop to use the included `docker-compose.yml`.

## Start locally

1. Copy `.env.example` to `.env` and set values appropriate to your machine. Replace `JWT_SECRET` with a unique random secret of at least 32 characters. Do not commit `.env`.
2. Start MongoDB. With Docker: `docker compose up -d mongo`. Without Docker, start MongoDB Community on `127.0.0.1:27017` or change `MONGODB_URI`.
3. Install exact workspace dependencies: `npm install`.
4. Run API and web client together: `npm run dev`.
5. Open `http://localhost:5173`. The card calls `GET /api/v1/readiness` through the Vite proxy. It says “System ready” only when MongoDB is connected.

To use the separately offered background-analysis path, also start the queue with `docker compose up -d queue` (and `cache` if using suggestion caching), then run `npm run worker` in another terminal with the same `.env`. The worker and API need the same MongoDB and queue configuration. Use separate MongoDB databases and `QUEUE_NAME` values for separate environments. Queue Redis must support BullMQ and use AOF plus `noeviction`. The background path remains under development; see `CACHING_AND_BATCHING.md` for current limits and recovery caveats. The existing synchronous analysis action remains available without the worker.

## Production build and checks

```powershell
npm run lint
npm run format:check
npm run test
npm run build
```

Run the API without its watcher with `npm run start --workspace server`. Build output goes to `client/dist`; set `SERVE_CLIENT=true` to let Express serve it on the same origin.

## Diagnostics

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/health
Invoke-WebRequest http://localhost:4000/api/v1/readiness
```

`health` returns HTTP 200 when Express is running. `readiness` returns HTTP 200 only for an active MongoDB connection; HTTP 503 is an honest database-unavailable result. Use `CORS_ORIGIN` as a comma-separated list when another frontend origin is needed.

## Actual Phase 1 verification

The Phase 1 workspace was checked with `npm run lint`, `npm run format:check`, `npm run test`, and `npm run build`; all passed. The test suite contains seven tests (two client and five server). A live Vite development proxy check returned HTTP 200 from both `/api/v1/health` and `/api/v1/readiness`, confirming that MongoDB was available at the local example URI.

Docker itself was not installed in the verification environment, so Docker Compose was not used. Later local synthetic load measurements and their limitations are documented in `LOAD_TEST_RESULTS.md`; production capacity is not established.
