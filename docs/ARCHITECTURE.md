# Architecture

ResumeLens AI is a feature-based modular monolith. React handles interaction; Express owns authentication, authorization, validation and feature APIs; services and providers perform domain work. MongoDB stores owner-scoped records. The queue and cache use separate Valkey instances so eviction cannot remove jobs or locks. A separate BullMQ worker handles the optional asynchronous path.

```mermaid
flowchart LR
  Browser[React browser] -->|same origin /api| API[Express modular monolith]
  API --> Mongo[(MongoDB)]
  API -->|admission| Mongo
  API -->|validated job| Queue[(Valkey queue AOF / noeviction)]
  Queue --> Worker[BullMQ worker]
  Worker --> Mongo
  Worker --> Provider[Mock or Gemini]
  API --> Provider
  API --> Cache[(Separate bounded Valkey cache)]
  API --> Jobs[Public jobs providers]
```

`POST /analyses` executes synchronously; `POST /analysis-jobs` accepts durable work into a MongoDB admission ledger, followed by queue publication and worker reconciliation. See [CACHING_AND_BATCHING.md](CACHING_AND_BATCHING.md) for incomplete recovery and cache wiring. Parser child processes bound PDF/DOCX extraction. React Query caches server state; the result view exposes verified quotations and deterministic scores.

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as Express
  participant D as MongoDB
  participant P as Mock / Gemini
  U->>A: Authenticated analysis request + consent when external
  A->>D: Load owner-scoped resume and job
  A->>P: Redacted untrusted input; bounded structured request
  P-->>A: JSON output
  A->>A: Validate schema, verify evidence, calculate score
  A->>D: Persist analysis and execution metadata
  A-->>U: Persisted result and evidence
```

`SERVE_CLIENT=true` serves the built SPA from the same origin. API failures and missing assets remain 404s; readiness only checks MongoDB, not worker/provider health. Cookies are Secure in production and require HTTPS. Local HTTP Compose uses development mode. No production capacity is claimed; see [LOAD_TEST_RESULTS.md](LOAD_TEST_RESULTS.md) and [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
