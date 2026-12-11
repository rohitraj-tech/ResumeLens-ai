# Extensibility guide

## Adding a server feature

1. Create `server/src/modules/<feature>/`.
2. Put HTTP routes in `<feature>.routes.js`; keep business decisions in `<feature>.service.js`.
3. Add Zod request schemas before business logic. Never send unvalidated client input to MongoDB or an AI provider.
4. Add Mongoose models/repositories only when the feature persists data.
5. Register the router in `server/src/app.js` and cover success, invalid input, ownership, and failure cases with tests.

## Adding a client feature

1. Place the page, view-specific components, query hooks, and tests in `client/src/features/<feature>/`.
2. Keep reusable buttons, form controls, and layout components in `client/src/components/`.
3. Call APIs through `client/src/services/`; TanStack Query owns remote loading, failure, success, caching, and refresh state.
4. Make every visible control work or do not render it.

## Adding AI safely

The provider boundary under `server/src/integrations/ai/` currently implements Gemini and a deterministic mock; Ollama remains unimplemented. Add an adapter only when needed. Validate output against a Zod schema, retain source evidence, record model/provider metadata, and never infer candidate history not present in the resume. Automated tests must use the deterministic mock rather than an external provider.

## Future boundaries

Authentication establishes a request user context before candidate/resume routes. Every database query must constrain by that context. Both synchronous analysis and an incomplete BullMQ/Valkey background path exist; see `CACHING_AND_BATCHING.md` before extending recovery or caching. Do not add a new queue, provider or service without a measured need.
