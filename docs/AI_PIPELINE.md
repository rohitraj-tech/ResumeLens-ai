# AI pipeline

See [AI_ENGINE.md](AI_ENGINE.md) for provider setup, API contracts, privacy, consent and exact limits. The selected owned resume and job are normalized, best-effort contact-masked and treated as untrusted data. The configured grouped or sequential provider returns schema-constrained JSON. Zod and evidence validation reject malformed output and verify contiguous quotes and offsets. Deterministic scoring then runs independently from the provider. A verified quotation proves textual occurrence, not skill or truth.

The mock provider is deterministic demo/test logic, not generative AI. Gemini uses the official Google SDK only after a local API key, free-tier/billing attestation and per-request consent. Limits, timeouts and one bounded malformed-output retry are applied. There is no automatic paid fallback; live Gemini integration is unverified in this workspace. Ollama is not implemented.
