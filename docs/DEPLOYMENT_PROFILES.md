# Deployment profiles

## Local, full infrastructure (Compose)

Requires Docker Desktop with Compose, Node only if using native development, available RAM and free ports 4000, 27017, 6379 and 6380. Copy `.env.example` to `.env`, generate a unique random `JWT_SECRET` (at least 32 characters), keep `AI_PROVIDER=mock`, and run:

```powershell
Copy-Item .env.example .env
# Edit .env and replace JWT_SECRET with a unique random secret.
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:4000/api/v1/readiness
```

Open `http://localhost:4000`. App and worker use the same image and database/queue; Mongo and queue data have volumes, cache is disposable, and queue AOF/noeviction is separate from bounded cache eviction. MongoDB and Valkey ports bind to loopback; do not expose this unauthenticated local infrastructure publicly. The API readiness endpoint checks MongoDB only; worker container health is process liveness, not proof of processing. Verify an actual background job. No original resume files are retained. `docker compose stop` preserves volumes; avoid `down -v` unless you intend to delete all data. This Windows environment did not have Docker; the Compose image and runtime are **not verified here**.

The local HTTP profile intentionally uses `NODE_ENV=development` so cookies are not marked Secure; structured logging remains enabled. It is for loopback development only. For HTTPS use `NODE_ENV=production`, `SERVE_CLIENT=true`, a correct HTTPS `CORS_ORIGIN`, strong secrets, an authenticated and network-isolated database, and a trusted proxy configuration reviewed for the deployment.

## Native development

Install Node.js 24, run MongoDB Community, and run two compatible Redis/Valkey instances if background jobs are needed. The queue must support BullMQ, `CONFIG GET`, AOF and `noeviction`; cache must be a separate bounded instance. Copy `.env.example` to `.env`, set MongoDB URI and a random `JWT_SECRET`, then:

```powershell
npm ci
npm run dev
# In a second terminal, after the durable queue is available:
npm run worker
```

Open `http://localhost:5173`. Without a safe queue, synchronous mock/Gemini analysis still works; background admission returns an explicit 503. The native same-origin built application was verified with Node 24, MongoDB 7 and Redis 7 using synthetic mock input. The separate `scripts/verify-same-origin.ps1` and its `-Background` mode exercise those paths against an existing local MongoDB and test Redis instances on ports 6390/6391. Docker Compose and a clean `npm ci` were not independently verified in this environment.

## Free cloud: synthetic synchronous demo only

Render's free web service can serve the built client and Express from one origin, with Atlas free for persistence. This is an **unverified deployment recipe**, not a deployed service. Create no resource or billing account without explicit authorization. Confirm provider limits and billing first. Configure a Render free web service manually with build `npm ci --include=dev && npm run build` and start `npm run start --workspace server`. The explicit `--include=dev` makes Vite available when `NODE_ENV=production` is also set at build time. Set `NODE_ENV=production`, `SERVE_CLIENT=true`, `AI_PROVIDER=mock`, `LOG_PRETTY=false`, a unique `JWT_SECRET`, an Atlas free `MONGODB_URI`, and `CORS_ORIGIN` equal to the exact public HTTPS origin. Choose `TRUST_PROXY` only after reviewing the actual trusted proxy chain and rate-limit behavior. Use synthetic inputs. The mock is labeled and does not call an AI model.

Render free Key Value lacks persistence, and only one free instance per workspace is documented; the app requires a persistent noeviction queue plus a separate cache. No compatible durable free hosted Redis or same-service worker configuration has been verified. **Do not claim background jobs work in this profile**: queue admission should return 503, and the synchronous mock flow remains available. Do not use an in-process worker with ephemeral storage as a durability workaround. Sleep/restart can interrupt synchronous requests; retry safely. External job-feed availability, Atlas connection/quotas, CORS, cookie security and outbound bandwidth must be rechecked in the actual deployment. Cloud full end-to-end, real Gemini and recovery have not been tested.
