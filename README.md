# ResumeLens AI

**Understand your fit. Improve with evidence.**

ResumeLens AI is a MERN application for comparing a resume with a job description. It presents an estimated job-match score, identifies possible skill gaps, and links its findings to quotations from the supplied resume. Users can review suggestions, maintain resume versions, track learning tasks, and download reports.

> **Project status:** This is an evolving portfolio project, not a finished production hiring system. A match score is an estimate, not an official ATS score, hiring probability, or proof of professional ability. The default provider is a deterministic **mock**, not live AI. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for the current status and outstanding work.

![Analysis dashboard with synthetic input and mock-provider results](docs/screenshots/analysis-dashboard.png)

The screenshot is a real capture of the application using synthetic input and a mock provider. Additional captures: [mobile analysis](docs/screenshots/ui-audit/analysis-360.png) and [desktop overview](docs/screenshots/ui-audit/overview-1920.png).

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Getting started](#getting-started)
- [Using the application](#using-the-application)
- [AI providers and privacy](#ai-providers-and-privacy)
- [Architecture](#architecture)
- [Application workflow](#application-workflow)
- [Project structure](#project-structure)
- [Important files](#important-files)
- [How the data flows](#how-the-data-flows)
- [Scoring](#scoring)
- [Environment variables](#environment-variables)
- [Background jobs and Docker](#background-jobs-and-docker)
- [API overview](#api-overview)
- [Tests and production build](#tests-and-production-build)
- [Troubleshooting](#troubleshooting)
- [Security and known limitations](#security-and-known-limitations)
- [Measurements and further documentation](#measurements-and-further-documentation)

## Features

- **Authentication:** Registration, login, logout, revocable sessions, HTTP-only cookies, and owner-scoped resources.
- **Resume ingestion:** Upload PDF or DOCX, or enter text directly. Review and correct extracted text before saving. The default upload limit is 5 MB; OCR is not implemented.
- **Job descriptions:** Save and edit the role, company, description, and optional preferred skills.
- **Analysis results:** Review identified requirements, direct/related/missing/uncertain matches, an estimated score, and score components.
- **Evidence Explorer:** Inspect verified resume quotations and highlight their saved source offsets. A verified quotation confirms that text appears in the document; it does not prove ability.
- **Resume improvement:** Review, edit, accept, or reject suggestions, then save an immutable version. The mock provider only produces basic deterministic formatting suggestions.
- **Resume versions and skills:** Compare eligible versions, review a skills matrix, and maintain a self-reported learning checklist. Completing a task does not create verified experience.
- **Reports and history:** Access saved analyses and download PDF, CSV, or JSON reports.
- **Job opportunities:** Browse available India and remote listings from configured external sources, with links to their original pages. Availability depends on those sources.
- **AI Engineering Lab:** Inspect available execution traces and run labeled synthetic mock benchmarks. Live-provider benchmarks are not available.

## Technology stack

| Layer                  | Technologies                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Frontend               | React, Vite, JavaScript, Tailwind CSS, React Router, TanStack Query, Recharts, Lucide |
| Backend                | Node.js, Express, Zod, Pino, Mongoose                                                 |
| Database               | MongoDB Community or a separately configured MongoDB Atlas cluster                    |
| AI                     | Deterministic mock; optional Gemini through the official Google Gen AI SDK            |
| Background work        | BullMQ and compatible Redis/Valkey; separate cache service where configured           |
| Documents              | PDF-Parse, Mammoth, PDFKit                                                            |
| Testing and operations | Vitest, Supertest, Playwright, k6, Docker Compose, GitHub Actions                     |

OpenAI credits, paid authentication, and paid PDF generation are not required. An Ollama adapter is not implemented. Check current provider terms and quotas before enabling an external service.

## Getting started

The following instructions run the **synchronous mock workflow** locally. MongoDB is required; Redis and a worker are optional for this path. Run the commands from the project root in PowerShell.

### 1. Install prerequisites

- Node.js 24 is recommended. The root `package.json` supports Node 22.12+ in the 22 line, Node 24, or Node 26+.
- npm.
- MongoDB Community running locally, or a configured MongoDB connection.
- Docker Desktop is optional for running the supplied container profile.

```powershell
node --version
npm --version
```

### 2. Install dependencies

```powershell
npm install
```

The root npm workspace manages the client and server dependencies. For a clean lockfile-based installation, use `npm ci`; it replaces the existing `node_modules` directory.

### 3. Configure the environment

Create `.env` only if it does not already exist:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Open `.env` and replace `JWT_SECRET` with a unique random secret of at least 32 characters. This command generates one locally; copy its output into the private `.env` file and do not share it:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

For the default local setup, confirm these values:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/resumelens_ai
AI_PROVIDER=mock
CORS_ORIGIN=http://localhost:5173
```

Keep `.env` private; it is excluded by `.gitignore`. Do not overwrite an existing working configuration. The complete list of options is in [.env.example](.env.example).

### 4. Start MongoDB

Start your MongoDB Community service and ensure it listens at the configured address. If Docker Desktop is installed and running, the included MongoDB service is another option:

```powershell
docker compose up -d mongo
```

### 5. Start the frontend and API

```powershell
npm run dev
```

This starts both Vite and the Express API:

- Frontend: [http://localhost:5173](http://localhost:5173)
- API health: [http://localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)
- Database readiness: [http://localhost:4000/api/v1/readiness](http://localhost:4000/api/v1/readiness)

Vite proxies `/api` requests to Express. Readiness returns HTTP 200 when MongoDB is connected and HTTP 503 when it is not ready. Press `Ctrl+C` in the terminal to stop the development processes. To start either process separately, use `npm run dev:client` or `npm run dev:server`.

## Using the application

1. Open the frontend and register or log in. Use synthetic data for demonstrations and tests.
2. Open **Prepare inputs**. Upload a PDF/DOCX or paste resume text, then review the extracted text.
3. Enter the job title, company, and actual job description. Only classify skills as required or preferred when the posting supports that classification.
4. Review and save the inputs, then run a synchronous analysis. Mock results are visibly labeled.
5. Inspect the **Overview**, **Skills**, **Evidence**, and **Improvements** tabs. The dashboard's **What to add or review** checklist displays identified gaps from the saved analysis.
6. Open **Improvement Studio**, select a resume and version, review or edit suggestions, and save a new version. Only add experience and skills that are true.
7. Compare compatible versions, download reports from **History & reports**, and sign out from the user menu.

If the score is unavailable, review the actual job requirements and run a new analysis. The mock recognizes a limited skill list, and may treat alternatives such as “Java or Python” as separate requirements. Previously saved results do not automatically change when the analysis logic changes.

## AI providers and privacy

|                     | Mock                                                      | Gemini                                                   |
| ------------------- | --------------------------------------------------------- | -------------------------------------------------------- |
| Default             | Yes                                                       | No; requires explicit configuration                      |
| External model call | No                                                        | Yes, to Google                                           |
| Output              | Limited fixed-skill simulation; basic formatting rewrites | Model-generated structured output, subject to validation |
| Data handling       | Processed by the local application                        | Selected content is sent to the provider after consent   |
| Verification        | Automated synthetic tests                                 | Live integration has not been verified in this workspace |

The mock is not a semantic AI model and its output is not a reliable hiring assessment. To configure Gemini, first verify the **current** model availability, free-tier quota, terms, and disabled billing for your Google project. Then configure `AI_PROVIDER=gemini`, `AI_MODEL`, `GEMINI_API_KEY`, and `AI_FREE_TIER_CONFIRMED=true` in the server environment. The confirmation flag is an operator attestation; the application cannot verify Google billing status. Never put the key in frontend code, Git, or chat.

External analysis requires explicit consent. Contact masking is best effort; names and other identifying details may remain. Start with synthetic resumes. See the [step-by-step Gemini setup](docs/GEMINI_SETUP.md), [AI_ENGINE.md](docs/AI_ENGINE.md), and [COST_AND_QUOTA_LIMITS.md](docs/COST_AND_QUOTA_LIMITS.md).

## Architecture

ResumeLens AI uses a **feature-based modular monolith**: React is a separate client, while the backend features are composed into one Express application. A separate BullMQ worker is optional for background processing.

```mermaid
flowchart LR
  Browser[Browser] --> Client[React and Vite]
  Client -->|REST /api/v1| API[Express API]
  API --> DB[(MongoDB)]
  API --> Parser[Isolated PDF / DOCX parser]
  API --> Provider[Mock or Gemini provider]
  API --> Queue[(Durable Redis / Valkey queue)]
  Queue --> Worker[BullMQ worker]
  Worker --> DB
  Worker --> Provider
  API --> Cache[(Separate cache service)]
```

In development, Vite proxies API requests. In a built same-origin profile, Express can serve `client/dist` when `SERVE_CLIENT=true`. The cache node represents the available separate cache infrastructure; analysis-result caching is not fully wired. Queue recovery and cancellation have documented limitations.

### Analysis request sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as React client
  participant API as Express API
  participant DB as MongoDB
  participant AI as Mock or Gemini
  User->>UI: Upload resume and enter job details
  UI->>API: Save reviewed inputs
  API->>DB: Store owner-scoped records
  User->>UI: Start analysis
  UI->>API: Request analysis
  API->>DB: Verify ownership and reserve quota
  API->>AI: Send bounded input (consent required for Gemini)
  AI-->>API: Return structured output
  API->>API: Validate schema and quotations; calculate score
  API->>DB: Persist analysis and execution metadata
  API-->>UI: Return saved result
  UI-->>User: Show score, gaps and evidence
```

## Application workflow

```mermaid
flowchart TD
  Start([Register or sign in]) --> Resume[Upload PDF / DOCX or enter resume text]
  Resume --> ReviewText[Review and correct extracted text]
  ReviewText --> Job[Enter a real job description]
  Job --> Review[Review and save inputs]
  Review --> Analysis{Choose analysis path}
  Analysis -->|Synchronous| Validate[Run provider and validate output]
  Analysis -->|Queue and worker configured| Queue[Submit background job]
  Queue --> Validate
  Validate --> Results[View score, requirements and evidence]
  Results --> Studio[Review improvements in Studio]
  Studio --> Version[Save a new resume version]
  Version --> Compare[Compare compatible versions]
  Results --> Reports[Download saved analysis report]
```

## Project structure

```text
resumelens-ai/
├── client/                         React frontend
│   ├── src/
│   │   ├── main.jsx                Browser entry point
│   │   ├── app/                    Application providers and routes
│   │   ├── components/             Shared layout, branding, UI primitives
│   │   ├── features/               Screens organized by product feature
│   │   ├── hooks/                  Shared hooks, including theme
│   │   ├── services/               HTTP and system API helpers
│   │   ├── styles/                 Global styles and design tokens
│   │   └── utils/                  Shared utilities
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── server.js               API startup and shutdown
│   │   ├── app.js                  Express application composition
│   │   ├── worker.js               BullMQ worker entry point
│   │   ├── config/                 Environment, database, logging
│   │   ├── middleware/             Authentication, CSRF, errors
│   │   ├── integrations/           AI providers, queue, cache
│   │   ├── modules/                Feature routes, models, services
│   │   └── shared/                 Shared errors and helpers
│   ├── tests/                      Backend tests
│   └── package.json
├── docs/                           Architecture, API and verification reports
├── scripts/                        Local test and benchmark helpers
├── tests/e2e/                      Playwright browser scenarios
├── tests/load/                     Local-only k6 workloads
├── .github/workflows/ci.yml        CI configuration
├── .env.example                    Environment template
├── docker-compose.yml              Local container profile
├── AGENTS.md                       Permanent project instructions
├── IMPLEMENTATION_STATUS.md        Progress and remaining work
└── package.json                    Root npm workspace and scripts
```

## Important files

### Frontend

| File / folder                                                       | Responsibility                                                               |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `client/src/main.jsx`                                               | Initializes the theme and mounts the React application.                      |
| `client/src/app/App.jsx`                                            | Provides TanStack Query, routing, and authentication context.                |
| `client/src/app/router.jsx`                                         | Defines public and protected routes; lazy-loads the analysis page.           |
| `client/src/components/layout/AppShell.jsx`                         | Provides the authenticated sidebar, header, and responsive workspace.        |
| `client/src/features/auth/`                                         | Implements authentication screens, session state, and protected routes.      |
| `client/src/features/documents/Workflow.jsx`                        | Handles the upload, job description, review, and analysis workflow.          |
| `client/src/features/analysis/AnalysisPage.jsx`                     | Selects, loads, and runs saved analyses.                                     |
| `client/src/features/analysis/AnalysisDashboard.jsx`                | Composes the score, tabs, evidence, and recommendations.                     |
| `client/src/features/analysis/ResumeGaps.jsx`                       | Displays missing, uncertain, and related requirements from the saved result. |
| `client/src/features/analysis/EvidenceExplorer.jsx`                 | Checks offsets and highlights source text for the selected requirement.      |
| `client/src/features/system/HomePage.jsx` / `OverviewInsights.jsx`  | Render the workspace overview and latest analysis insights.                  |
| `client/src/features/improvements/StudioPage.jsx`                   | Handles resume drafts, suggestion review, and version creation.              |
| `client/src/features/versions/`, `skills/`, `history/`, `settings/` | Implement version comparison, learning tasks, reports, and settings.         |
| `client/src/features/career/` / `lab/`                              | Implement job discovery, the resume builder, and engineering lab screens.    |
| `client/src/styles/index.css`                                       | Contains global design tokens and shared styles.                             |
| `client/vite.config.js`                                             | Configures Vite plugins, the `@` alias, and the development API proxy.       |

### Backend

| File / folder                                                               | Responsibility                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `server/src/server.js`                                                      | Loads configuration, connects MongoDB, starts HTTP, and shuts down gracefully. |
| `server/src/app.js`                                                         | Assembles Express middleware, security, rate limits, and feature routes.       |
| `server/src/config/env.js`                                                  | Validates environment variables and applies defaults.                          |
| `server/src/config/database.js` / `logger.js`                               | Manage MongoDB connections and structured logging with redaction.              |
| `server/src/middleware/auth.js` / `csrf.js`                                 | Authenticate sessions and protect mutation requests.                           |
| `server/src/middleware/errorHandler.js`                                     | Produces consistent error responses and safe error logs.                       |
| `server/src/modules/auth/`                                                  | Implements users, password hashing, sessions, and authentication endpoints.    |
| `server/src/modules/documents/document.routes.js` / `document.models.js`    | Implement resume, version, job-description, and draft APIs and models.         |
| `server/src/modules/documents/parser.js` / `parser.worker.js`               | Validate and extract PDF/DOCX content in a bounded child process.              |
| `server/src/modules/analysis/analysis.routes.js` / `analysis.service.js`    | Handle analysis requests and orchestrate the analysis pipeline.                |
| `server/src/modules/analysis/analysis.schema.js` / `analysis.validation.js` | Validate structured provider output, quotations, and match classifications.    |
| `server/src/modules/analysis/scoring.js`                                    | Calculates the deterministic numeric score.                                    |
| `server/src/modules/analysis/quota.service.js`                              | Reserves configured global and per-user usage.                                 |
| `server/src/integrations/ai/mock.provider.js` / `gemini.provider.js`        | Implement the local mock and external Gemini providers.                        |
| `server/src/integrations/queue/` / `server/src/worker.js`                   | Implement queue admission, processing, recovery support, and worker lifecycle. |
| `server/src/modules/improvements/`, `versions/`, `skills/`                  | Implement rewrite validation, version operations, and learning-task APIs.      |
| `server/src/modules/reports/`, `account/`, `opportunities/`, `lab/`         | Implement report downloads, account settings, job feeds, and lab endpoints.    |

For a deeper walkthrough, see [CODEBASE_WALKTHROUGH.md](docs/CODEBASE_WALKTHROUGH.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md), and the [architecture decision records](docs/adr/).

## How the data flows

1. **Authentication:** `AuthPage.jsx` → auth API → `auth.routes.js` → `auth.service.js` and `auth.models.js` → HTTP-only session cookie. The server derives resource ownership from the session.
2. **Resume upload:** `Workflow.jsx` → document API → `document.routes.js` → `parser.js` and `parser.worker.js` → normalized text. The user reviews the preview before saving; original files are not retained unnecessarily.
3. **Job input:** The workflow sends the job description to document routes, which save an owner-scoped `JobDescription` in MongoDB.
4. **Analysis:** Analysis UI → `analysis.routes.js` → `analysis.service.js` → ownership checks, quota reservation, provider call, validation, and scoring → persisted `Analysis` and `AIExecution` records.
5. **Results:** `AnalysisDashboard.jsx`, `ResumeGaps.jsx`, and `EvidenceExplorer.jsx` render saved data. Evidence offsets are checked against the saved snapshot before highlighting.
6. **Improvement:** `StudioPage.jsx` → improvement API → provider suggestion → rewrite validation → user review → version API creates a new snapshot.
7. **Report:** History → report endpoint → owner-scoped saved analysis → PDF, CSV, or JSON download. CSV output handles formula-like cells.

## Scoring

The server calculates the final number deterministically; the provider does not generate it. Default weights are:

| Component                                | Weight |
| ---------------------------------------- | -----: |
| Required skill coverage                  |    40% |
| Relevant project and experience evidence |    25% |
| Preferred skills                         |    15% |
| Resume clarity and structure             |    10% |
| Role-specific terminology                |    10% |

Verified direct and related quotations receive coverage credit. Unavailable components are excluded and remaining weights are redistributed. If no verified required or preferred requirement is available, the total is unavailable. Source-text verification does not prove actual ability or factual accuracy. See [SCORING.md](docs/SCORING.md) for formulas, edge cases, and versioning.

## Environment variables

See [.env.example](.env.example) for all defaults. Never commit a populated `.env` file.

| Variable                                                               | Purpose                                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `MONGODB_URI`                                                          | MongoDB connection string.                                        |
| `JWT_SECRET`, `SESSION_TTL_HOURS`                                      | Session signing secret and expiration.                            |
| `PORT`, `CORS_ORIGIN`, `SERVE_CLIENT`                                  | API port, allowed frontend origin, and built-client serving.      |
| `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`                            | Provider selection, model, and server-only API key.               |
| `AI_FREE_TIER_CONFIRMED`                                               | Operator attestation; it does not verify or disable billing.      |
| `AI_DAILY_REQUEST_CAP`, `AI_USER_DAILY_REQUEST_CAP`                    | Global and per-user application-level request reservations.       |
| `AI_DAILY_TOKEN_CAP`, `AI_USER_DAILY_TOKEN_CAP`                        | Estimated-token reservations; separate from provider-side quotas. |
| `QUEUE_REDIS_URL`, `CACHE_REDIS_URL`, `QUEUE_NAME`                     | Separate queue/cache connections and queue namespace.             |
| `WORKER_CONCURRENCY`, `USER_PENDING_LIMIT`, `GLOBAL_PENDING_LIMIT`     | Background workload limits.                                       |
| `RESUME_FILE_MAX_BYTES`, `RESUME_TEXT_MAX_CHARS`, `JOB_TEXT_MAX_CHARS` | Input-size limits.                                                |
| `SCORING_WEIGHTS`                                                      | Optional JSON override with five non-negative weights totaling 1. |

Daily limits also apply to mock mode. For local mock testing they can be adjusted responsibly; before enabling Gemini, review the actual provider quota and billing status. Restart the process after configuration changes.

## Background jobs and Docker

**Synchronous analysis** requires the API and MongoDB; it does not require a worker.

**Background analysis** requires a compatible durable queue and a separate worker. The queue must use append-only persistence and `noeviction`. With Docker Desktop available, one local development option is:

```powershell
docker compose up -d mongo queue cache
npm run dev
# In a second terminal, using the same .env:
npm run worker
```

The full Compose profile is configured to run the built client, API, worker, MongoDB, and separate queue/cache services:

```powershell
docker compose up --build -d
docker compose ps
```

The Compose application is exposed at `http://localhost:4000`. Check for port conflicts. `docker compose down` stops services; adding `-v` deletes named volumes and should only be used when their data can be discarded. The full Compose configuration was not executed in this workspace. See [CACHING_AND_BATCHING.md](docs/CACHING_AND_BATCHING.md) for recovery and cancellation limitations, and [DEPLOYMENT_PROFILES.md](docs/DEPLOYMENT_PROFILES.md) for deployment options.

## API overview

All paths below are relative to `/api/v1`. Authenticated mutations use the existing CSRF origin/header checks; client request helpers handle them.

| Feature             | Example endpoints                                                                   |
| ------------------- | ----------------------------------------------------------------------------------- |
| System              | `GET /health`, `GET /readiness`                                                     |
| Authentication      | `POST /auth/register`, `POST /auth/login`, `GET /auth/session`, `POST /auth/logout` |
| Documents           | `POST /resumes/extract`, `GET/POST /resumes`, `GET/POST /jobs`, `GET/PUT /draft`    |
| Analysis            | `GET /analysis/config`, `POST/GET /analyses`, `GET /analyses/:id`                   |
| Background jobs     | `POST /analysis-jobs`, `GET /analysis-jobs/:id`, `POST /analysis-jobs/:id/cancel`   |
| Versions and skills | `/resumes/:resumeId/versions`, `/skill-intelligence/:analysisId`, `/learning-tasks` |
| Reports             | `GET /analyses/:id/report/pdf`, `/csv`, `/json`                                     |
| Other               | `/improvements/suggest`, `/opportunities`, `/lab/executions`, `/account/profile`    |

These are endpoint examples, not complete request contracts. See [AUTH_API.md](docs/AUTH_API.md), [DOCUMENTS_API.md](docs/DOCUMENTS_API.md), [AI_ENGINE.md](docs/AI_ENGINE.md), [REPORTS_AND_SETTINGS.md](docs/REPORTS_AND_SETTINGS.md), and [CAREER_TOOLS.md](docs/CAREER_TOOLS.md).

## Tests and production build

```powershell
npm run lint
npm run format:check
npm run test
npm run build
```

The test command runs client and server workspace suites. Some integration tests are skipped unless disposable MongoDB/Redis services are configured. Ordinary automated tests do not call external AI providers. The frontend build is written to `client/dist/`.

Playwright requires a browser and a running isolated local test application/database. Tests create synthetic accounts and data, so use a disposable database rather than a personal one. See [TEST_REPORT.md](docs/TEST_REPORT.md) for prerequisites and recorded coverage.

```powershell
npx playwright install chromium
# Start an isolated mock test API and frontend first, then:
npx playwright test --config client/playwright.config.js
```

Set `PLAYWRIGHT_BROWSER_PATH` to use an installed browser and `PLAYWRIGHT_BASE_URL` to override the test URL. Background scenarios require their own queue and worker. A passing suite does not establish exhaustive UI coverage or verify live Gemini. Run k6 workloads only against an authorized local or dedicated environment with the mock provider; see [LOAD_TEST_RESULTS.md](docs/LOAD_TEST_RESULTS.md).

## Troubleshooting

| Problem                    | What to check                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend does not open     | Check the `npm run dev` terminal and port 5173 for an existing process or conflict.                                                                                |
| Readiness returns 503      | Check that MongoDB is running and `MONGODB_URI` points to it.                                                                                                      |
| Login or session fails     | Use the configured frontend origin, enable cookies, and check `CORS_ORIGIN` and the stable `JWT_SECRET`.                                                           |
| Upload fails               | Check PDF/DOCX type, signature, and file size. Password-protected or scanned files may not parse; direct text is an alternative.                                   |
| Score unavailable          | Verify the real job description contains clearly stated requirements and run a new analysis. Mock skill recognition is limited.                                    |
| Daily AI limit reached     | Review configured application caps. Adjust mock-only local limits cautiously; do not blindly raise Gemini limits.                                                  |
| Background job unavailable | Check durable queue configuration, `noeviction`, connection URL, and the separate worker. Synchronous analysis is a separate path.                                 |
| Gemini fails               | Check the key, configured model, quota, consent, and billing status without exposing credentials. Live integration is unverified.                                  |
| Unsaved Studio edits       | Save your changes before leaving. The app prompts for in-app navigation and browser back/forward; browser reload or tab closure uses the browser's native warning. |

## Security and known limitations

- Passwords are hashed, sessions use HTTP-only cookies, and resource ownership is checked server-side. See [SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md).
- Analyses retain contact-masked resume and job snapshots for reproducible evidence. Masking is best effort and other personal information can remain. Deleting a resume or job alone does not automatically delete its analysis snapshots; delete the analysis separately.
- External-provider retention is governed by provider terms. Local deletion cannot guarantee deletion of provider copies. Full account and complete personal-data deletion are not implemented.
- Background recovery/cancellation, analysis-result caching, exhaustive UI/security verification, live Gemini, and cloud deployment still have gaps. [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) is the current source of truth.
- A possible free-cloud profile is documented as an unverified synchronous mock demo; the full durable architecture is not guaranteed on free services. No external deployment or billing was activated.

## Measurements and further documentation

One documented local synthetic 100-VU mock run reported ordinary API p95 of **68.94 ms**, reconciled 2,938 accepted job IDs, and recorded 1,385 parser-capacity HTTP 503 responses. The run used raised local limits and incomplete resource accounting, so it does **not** establish production capacity. Read the methodology and caveats in [LOAD_TEST_RESULTS.md](docs/LOAD_TEST_RESULTS.md); synthetic lab measurements are in [BENCHMARK_RESULTS.md](docs/BENCHMARK_RESULTS.md).

Additional references: [database design](docs/DATABASE_DESIGN.md) · [AI pipeline](docs/AI_PIPELINE.md) · [scalability](docs/SCALABILITY.md) · [UI acceptance checklist](docs/UI_ACCEPTANCE_CHECKLIST.md) · [interview guide](docs/INTERVIEW_GUIDE.md) · [final delivery report](FINAL_DELIVERY_REPORT.md).
