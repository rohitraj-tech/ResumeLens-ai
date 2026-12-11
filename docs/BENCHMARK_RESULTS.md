# AI Engineering Lab: measured synthetic run

Command: `node scripts/benchmark-lab.js 20`, run locally on 9 December 2026 with the deterministic mock provider and five fictional cases. Each row has 20 measured samples. Latency is in-process experiment latency, not an HTTP, network, database, queue or live-provider measurement. The configurations run sequentially, so warm-up, runtime optimization and machine activity affect comparisons. The small sample is not a load test.

| Strategy   | Experiment cache | Provider calls including warm-up | Measured hits / misses | p50 ms | p95 ms |
| ---------- | ---------------- | -------------------------------: | ---------------------: | -----: | -----: |
| Sequential | Cold             |                               40 |                 0 / 20 |  0.672 |  6.412 |
| Sequential | Warm             |                               10 |                 20 / 0 |  0.000 |  0.004 |
| Grouped    | Cold             |                               20 |                 0 / 20 |  0.260 |  0.557 |
| Grouped    | Warm             |                                5 |                 20 / 0 |  0.000 |  0.001 |

The warm-up populates a separate in-memory map once for each of the five examples. Warm-up calls are included in provider call totals but are excluded from timed samples and hit/miss counts. Values rounded to zero are below timer reporting precision, not instantaneous work. There were zero validation failures and zero retries in this run. Input/output tokens were not reported by the mock; queue wait was unavailable because this in-process experiment bypasses the queue. The application's analysis-result cache is not operational, so this is not a measurement of that cache.

The synthetic evaluation produced 4 true positives, 0 false positives and 0 false negatives over five narrowly labeled matching cases; four of four returned evidence offsets matched the fictional source. One malformed response and one forged unsupported quotation were rejected. These checks demonstrate behavior on these examples only and do not establish model accuracy, prompt-injection resistance or professional competence. No live Gemini benchmark was performed.

The Lab runs this mock experiment on demand, limits sample count to 1–100, supports browser cancellation and JSON/CSV export, and returns p95 only for at least 20 samples. Results are not persisted. The application timeline is owner-scoped and reports measured normalization, provider requests, schema validation, evidence verification, scoring and analysis persistence for new executions; a background job's first attempt additionally records waiting time from acceptance to processing. Retries do not report this value because it would include previous processing time. Older executions may lack events. Evidence verification currently includes a second schema parse. Analysis-cache lookup is not active, and final execution-record persistence is not separately timed.

Unimplemented Phase 9 requirements: live opt-in benchmarks, real analysis-cache cold/warm measurements, fully exclusive stage-separated and failure timing, ordinary API latency, administrative system metrics, provider usage and quota dashboards, queue/job metrics, and resource usage. Phase 7's durable job and analysis-cache work remains incomplete. The Lab intentionally does not expose system-wide private details to regular users.
