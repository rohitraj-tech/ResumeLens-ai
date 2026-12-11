# Free-tier stack

> Current status: mock and Gemini providers are implemented; Ollama is **not** implemented. Local BullMQ background processing exists but has the recovery and cancellation limitations in `CACHING_AND_BATCHING.md`. Free cloud hosting is a synthetic demo profile, not a durable queue deployment. See `DEPLOYMENT_PROFILES.md` and `COST_AND_QUOTA_LIMITS.md` for current restrictions. The Phase 1 notes below are historical.

ResumeLens AI is designed to start with no paid dependency.

| Need               | Choice                                                                | Cost model                             |
| ------------------ | --------------------------------------------------------------------- | -------------------------------------- |
| Web UI             | React, Vite, Tailwind CSS, shadcn-compatible components, Lucide       | Open-source packages                   |
| API                | Node.js and Express                                                   | Open source                            |
| Database           | MongoDB Community locally, or MongoDB Atlas M0                        | Free local/self-hosted or free tier    |
| Validation/logging | Zod and Pino                                                          | Open source                            |
| Future AI          | Gemini API free-tier model, optional local Ollama, deterministic mock | Select a free-tier/local provider only |
| Queues/cache       | Self-hosted Valkey + BullMQ                                           | Open source/self-hosted                |
| Tests              | Vitest, Supertest, Playwright, k6                                     | Open source                            |

No account, billing profile, or automatic paid upgrade is configured by this repository. Atlas and Gemini are optional future integrations; use their free plans only and set spending alerts or hard limits where those services offer them. Never place any key in source control.

The Phase 1 npm dependencies use permissive open-source licenses (primarily MIT); confirm the installed lockfile's package metadata before distributing a derivative under a different licensing policy.

For this Phase 1 lockfile, `npm audit --omit=dev --audit-level=high` reported 0 production dependency vulnerabilities. Development-only dependency advisories should still be reviewed during dependency upgrades.

Phase 4 uses pdf-parse (Apache-2.0), Mammoth (BSD-2-Clause), Multer and yauzl (MIT). The installed pdf-parse version requires Node.js 20.16+ on the 20.x line or 22.3+. See `DOCUMENTS_API.md` for processing and storage limits.

Phase 5 uses the official `@google/genai` SDK (Apache-2.0), which requires Node.js 22 or newer. The default is the local mock; `AI_ENGINE.md` explains the explicit free-tier and consent requirements for Gemini.

Phase 6 uses Recharts (MIT); the installed package declares compatibility with React 19.
