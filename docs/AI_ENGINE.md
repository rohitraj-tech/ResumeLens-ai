# AI analysis and provider configuration

Authenticated users select their own saved resume and job description and can submit synchronous analysis or use the separately configured background-job path. The API stores the validated result and execution metadata. The background path is implemented but has the recovery and cancellation limitations described in `CACHING_AND_BATCHING.md`. It does not call OpenAI or switch providers automatically. The optional Ollama adapter is not implemented.

## Providers and zero-budget setup

**Model access check (11 December 2026):** Google's [deprecation guidance](https://ai.google.dev/gemini-api/docs/deprecations) states that `gemini-2.5-flash-lite` access requires prior Gemini 2.5 model usage. Google's [pricing page](https://ai.google.dev/gemini-api/docs/pricing) lists free-tier input and output for this model, but access, quota, and billing state are project-specific. Do not assume a newly created project can use it; check AI Studio and configure an available free-tier model. Follow [GEMINI_SETUP.md](GEMINI_SETUP.md); live integration remains unverified.

`AI_PROVIDER=mock` is the default. It is a deterministic local simulation with a small fixed skills dictionary, intended for tests and clearly labeled synthetic demonstrations. It is not live AI and does not make semantic inferences. Normal automated tests make no external AI calls.

The Gemini adapter uses the official `@google/genai` SDK. Its default model is `gemini-2.5-flash-lite`; `AI_MODEL`, `GEMINI_API_KEY`, timeout, output token/byte limits and daily request/token reservation caps are configured through environment variables. Google lists free-tier input and output for that model in its [pricing documentation](https://ai.google.dev/gemini-api/docs/pricing). Google says active rate limits depend on the project and can be viewed in [AI Studio](https://ai.google.dev/gemini-api/docs/rate-limits). Verify the current model, region, project quota, terms and billing status before enabling it. The project-specific free quota could not be verified here.

Only configure Gemini on a Google project with billing disabled and confirmed free access. Set `AI_PROVIDER=gemini`, provide the secret only in the server environment, and set `AI_FREE_TIER_CONFIRMED=true` after that verification. This switch is an operator attestation, **not** an API-enforced guarantee that Google billing is disabled. The application cannot inspect the billing account. Do not use a paid project. Never commit the key. No live Gemini request was made during implementation; SDK/model compatibility with a real project remains unverified.

The UI explains that Google receives the resume and job text and that free-tier content may be used to improve products. Each external analysis requires explicit consent. Email addresses, recognizable phone numbers and URLs are masked before transmission, preserving UTF-16 offsets; this is best-effort redaction, not anonymization. Names and other identifying data may remain. Use synthetic documents for initial demonstrations and avoid sending sensitive personal data unless the user has made an informed decision. Google terms and data practices can change.

## API

All endpoints use the authenticated owner's identity and `Cache-Control: no-store`. `POST` also requires the same CSRF origin and header as other workspace mutations.

- `GET /api/v1/analysis/config` returns the active provider, model and whether it is external.
- `POST /api/v1/analyses` accepts `{ "resumeId", "jobId", "consent": true }`. The IDs must belong to the authenticated user. Consent is required for Gemini. A completed analysis returns 201; failures preserve saved inputs.
- `GET /api/v1/analyses?page=1&limit=20` lists owned analysis metadata, with a maximum limit of 50.
- `GET /api/v1/analyses/:id` returns a single owned result; another user's ID returns 404.

Results are stored with provider, model, prompt version and resume hash. Since Phase 6, contact-masked resume and job snapshots are also stored separately with each new analysis for reproducible scoring and evidence exploration. Masking is best effort and other personal data may remain. Deleting the original resume or job does not delete these snapshots; delete the analysis to remove them. Executions record status, timing, consent and provider-reported usage where available; raw prompts, API keys and raw provider responses are not stored or logged by the analysis module. Offsets are zero-based UTF-16 indices in the analysis-time resume snapshot, with an exclusive end. See [SCORING.md](SCORING.md).

## Reliability and quota

The provider receives untrusted input as data under a versioned system instruction and returns structured JSON. Zod checks the shape and size. Exact quotations are checked against the text actually sent and the original source; unsupported skill/experience quotations are removed, and unsupported direct/related matches are downgraded to uncertain. Direct matches must contain the skill or a known alias. Requirement priority is downgraded when explicit supporting wording is absent. Related matches remain model interpretations, not verified facts. Quotation verification only confirms that words appear in a document; it does not prove experience, competence, or factual truth. Prompt injection defenses reduce risk but do not guarantee immunity.

The server performs at most one retry for malformed output, reserving quota for each call. `AI_STRATEGY` selects grouped or sequential application-level requests, as described in [CACHING_AND_BATCHING.md](CACHING_AND_BATCHING.md). Calls have a timeout and output bounds. Global and per-user daily reservations are each atomic in MongoDB but are separate operations; if the user reservation fails, the earlier global reservation remains consumed. Token reservations use a conservative estimate and are not reconciled downward; reported actual total tokens are recorded when available. Failed calls still consume reservations. These app limits are safeguards, not Google quota or a guarantee against charges if billing is enabled; they do not account for other applications using the same Google project or Google’s own quota-reset timezone. Provider 429 and local cap errors tell the user to retry later; automatic provider `Retry-After` handling is not yet implemented.

The analysis and execution are separate MongoDB writes. A database failure between writes may leave a completed result with incomplete execution metadata. Deployment hardening and complete asynchronous recovery remain unfinished.
