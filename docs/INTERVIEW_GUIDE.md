# Interview guide

Use only claims you can explain and verify. The project is an in-progress portfolio implementation, not a production service or proven 100-user system.

## Explain the project

**30 seconds:** ResumeLens AI compares a user's resume with a job description, shows evidence behind skill matches and calculates a reproducible estimated match score. It uses React, Express and MongoDB, with a deterministic demo provider and a configurable Gemini integration. Users can revise versions and export reports; background processing is available locally with known limitations.

**60 seconds:** I built a feature-based MERN application that accepts PDF, DOCX or text resumes and compares normalized content with a saved job description. The AI boundary returns structured output, validates its schema and checks quotations against the source before a separate deterministic scoring module computes an estimated match. The interface presents graphs, missing skills, evidence and recommendations. Authentication uses revocable HTTP-only cookie sessions and ownership-scoped queries. A local BullMQ worker uses a durable Valkey queue; an independent cache avoids evicting jobs. The default demo is mock, not real AI. Gemini requires a verified free-tier project and consent, and its live behavior is not yet verified.

**Two minutes:** ResumeLens AI addresses the problem that a single resume score does not explain what matched or what a candidate should improve. Users register, upload or write a resume, enter a job description and run an analysis. The parser validates file type, signatures and size and runs document extraction with safeguards. Express loads only the authenticated user's records, masks recognizable contact data and treats document text as untrusted. A mock or configured Gemini provider produces structured JSON, which is validated and checked against source quotations. A pure scoring module calculates a weighted estimated match; the UI presents the breakdown, evidence highlights and recommendations while distinguishing absent evidence from proof of lack of skill. Users can review conservative rewrite suggestions, save immutable versions, compare compatible analyses and export reports. Background requests use a MongoDB admission ledger and BullMQ worker with an AOF/noeviction queue and separate cache; crash and deletion handling remain incomplete. In a documented local 100-VU mock test, ordinary API p95 was 68.94 ms and 2,938 accepted job IDs reconciled, but 1,385 parser-capacity 503s occurred. Those numbers describe that local test, not production capacity. No live Gemini request or paid deployment was verified.

## Project-specific questions and answers

1. **Why a modular monolith?** It keeps one deployable API while separating feature responsibilities without premature network services.
2. **What runs in the browser?** React, Router, TanStack Query and presentation logic; credentials and provider keys remain server-side.
3. **What does Express do?** It composes security middleware, authentication, validation and feature routes.
4. **How is a user identified?** A signed JWT in an HTTP-only cookie references a database session and user.
5. **How is logout enforced?** The server revokes the session record; a valid signature alone is insufficient.
6. **How are old sessions invalidated after password change?** A credential version on the user and session must match.
7. **Why hash passwords?** A one-way bcrypt hash reduces exposure if database records leak; plaintext is never stored.
8. **What prevents CSRF?** Mutation routes require an allowed Origin and custom CSRF header; cookie SameSite is additional defense.
9. **What protects resource ownership?** Queries include the authenticated owner; clients cannot select another owner ID.
10. **Why return 404 for another user's resource?** It avoids confirming that the inaccessible resource exists.
11. **What validates inputs?** Zod schemas, file limits and format checks validate untrusted values before business work.
12. **How do health and readiness differ?** Health reports the HTTP process; readiness reports MongoDB connectivity, not worker or AI health.
13. **What does Pino log?** Structured metadata and server-generated request IDs; raw resumes, credentials and request query strings are excluded.
14. **Why avoid raw error logging?** Errors may contain connection strings, input text or other secrets.
15. **How are uploads bounded?** File size, MIME/extension/signature checks, child-process timeouts and DOCX decompression limits apply.
16. **What happens to uploaded files?** Extracted text is stored; original documents are not unnecessarily retained.
17. **Can a scanned PDF be parsed?** Not reliably without text; the application reports an extraction problem rather than claiming OCR.
18. **What is resume deduplication?** A normalized content hash and owner-scoped unique index detect duplicate content for that owner.
19. **Why save versions?** Immutable snapshots make edits and comparisons reviewable without mutating prior version text.
20. **What prevents fabricated experience?** Provider instructions, conservative rewrite validation and user review reduce risk; they cannot prove truth.
21. **Which AI providers exist?** Deterministic mock and an official Gemini SDK adapter; Ollama is not implemented.
22. **Is mock real AI?** No. It uses deterministic patterns and is visibly labeled as a simulation.
23. **What starts a Gemini call?** A configured provider, verified free-tier/billing attestation and explicit consent for that request.
24. **Is contact redaction complete anonymization?** No. Names and other identifying details may remain.
25. **How is prompt injection addressed?** Documents are labeled untrusted, outputs are constrained and evidence is checked; resistance is not guaranteed.
26. **Why validate model JSON?** Models can return malformed or unsupported fields; Zod rejects outputs outside the expected schema.
27. **What makes evidence explainable?** Exact quote and offsets point to text in a contact-masked snapshot.
28. **Does a quotation prove competence?** No; it only proves that the text appeared in the supplied document.
29. **Does Gemini generate the numeric score?** No. A pure deterministic module computes it from validated data.
30. **What are score weights?** Required 40%, relevant experience 25%, preferred 15%, structure 10% and terminology 10% by default.
31. **What if a scoring component is unavailable?** It is excluded and the remaining weights are renormalized.
32. **Is the score an ATS score or hiring probability?** Neither; it is explicitly labeled an estimated job-match score.
33. **How are aliases and duplicate skills handled?** Normalization and deduplication prevent duplicate credit according to scoring rules.
34. **What happens when AI output is invalid?** Schema/size/evidence validation rejects it; a bounded malformed-output retry may occur.
35. **How are AI timeouts handled?** An AbortController and timeout limit provider work, preserving saved inputs and returning an error.
36. **How is quota enforced?** Global and per-user request/token reservations are stored in MongoDB; separate reservations have failure windows.
37. **Why not automatically switch to paid providers?** It would violate user expectations and the zero-budget rule.
38. **What is grouped versus sequential?** Grouping combines compatible tasks in one application-level request; it is not a provider async Batch API.
39. **When is a background job accepted?** The API records bounded admission metadata and returns 202; the worker reconciles and processes it.
40. **Why two Valkey instances?** An evicting cache must not delete queue jobs or worker locks.
41. **Why AOF and noeviction for the queue?** Persistence reduces restart loss and noeviction prevents arbitrary job/lock eviction; guarantees still depend on failure modes.
42. **What happens if Redis is unavailable?** Background admission returns 503; the synchronous path and stored reports remain separately available.
43. **How are duplicate persisted results prevented?** A unique background job identifier and idempotent lookup constrain duplicate analysis records.
44. **Can a running job be cancelled?** A cancellation can be requested before validation. It is best effort: the provider call is not interrupted, quota may be consumed, and cancellation is rejected after validation begins.
45. **Is analysis-result caching complete?** No. Suggestion caching exists; the analysis-result cache is not wired into creation.
46. **What does the Lab measure?** Synthetic mock experiments and owner-scoped execution timing, not live provider accuracy or complete system health.
47. **How are job listings sourced?** India uses Youth4work's public API; remote listings use Arbeitnow. Links and source limitations are shown.
48. **Does a job search send the resume to the provider?** No. India search sends entered role/city; resume matching is local.
49. **How are CSV exports protected?** Spreadsheet formula-leading values are escaped; PDF and JSON also use persisted owner-scoped results.
50. **What does React Query provide?** Query caching, deduplication and loading/error state; it is not a source of truth independent of the server.
51. **Why show empty states?** They distinguish no data from fabricated metrics or a failure.
52. **How do you validate ownership?** Integration tests exercise authenticated cross-user denial on relevant APIs.
53. **Do automated tests call Gemini?** No; they use synthetic data and mock providers.
54. **What did the local target load test show?** 100 VUs with mock AI, ordinary p95 68.94 ms, 2,938 reconciled jobs and 1,385 parser 503s in the repeated run.
55. **Does that prove 100-user production capacity?** No. Local limits were overridden; memory accounting, rejection rate and deployment equivalence were incomplete.
56. **What are the cloud free-tier constraints?** Sleeping, cold starts, ephemeral storage, Atlas limits and nonpersistent free hosted queue options prevent claiming durable full cloud operation.
57. **Why same-origin hosting?** It simplifies cookie and CSRF behavior; production still requires HTTPS and correct origin/proxy settings.
58. **What is CI expected to run?** Lint, formatting, client tests, isolated MongoDB/Redis server tests and a production build with mock AI.
59. **What remains unfinished?** Complete account deletion, stronger cancellation/recovery guarantees, analysis caching, broader recovery/UI coverage and live Gemini/cloud verification.
60. **What would you do before production?** Resolve the documented security/recovery gaps, use authenticated isolated infrastructure, verify backups and perform representative load and penetration testing.

## Exercises

- Trace a 503 from `job.routes.js` through queue configuration and confirm no accepted job was silently dropped. Use disposable local services.
- Introduce an invalid evidence quote in a synthetic mock response and follow validation to the displayed uncertainty state.
- Add a new bounded owner-scoped report filter with a Zod schema, projection, index analysis and cross-user regression test.
- Add a new provider only after defining privacy, quota, timeout and schema behavior; test it with fixtures, never live credentials in CI.
