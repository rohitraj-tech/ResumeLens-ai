# ResumeLens AI engineering rules

- Never activate paid services or automatic billing.
- Never expose API keys or credentials.
- Never fake completed functionality.
- Never fabricate AI responses, metrics, screenshots or test results.
- Never implement non-functional visible buttons.
- Keep business logic separate from HTTP handling.
- Follow separation of concerns, DRY, KISS and YAGNI.
- Avoid unnecessary microservices, Kubernetes and overengineering.
- Use meaningful names and focused functions.
- Reuse existing services and components.
- Validate all untrusted inputs.
- Protect resource ownership.
- Handle loading, empty, success and failure states.
- Never trust raw AI outputs.
- Never fabricate candidate experience.
- Preserve existing working features.
- Use regression tests.
- Do not call external AI providers during ordinary automated tests.
- Do not claim 100-user capacity without measured evidence.
- Maintain future feature extensibility.
- Report genuine blockers transparently.

## Design foundation rules

- Use the original ResumeLens AI mark and the tagline “Understand your fit. Improve with evidence.”; do not copy third-party branding or assets.
- Use centralized design tokens in `client/src/styles/index.css`: dark background #0A0A0A, surface #141414, elevated surface #1C1C1C, primary #24CFA6, text #F5F5F5, secondary text #A1A1A1, border #262626, warning #F59E0B and error #EF4444.
- Use Space Grotesk for prominent headings, Inter for body content and JetBrains Mono for technical metrics, with local system fallbacks.
- Support persisted dark and light themes, readable contrast, keyboard focus, responsive layouts and reduced motion.
- Reuse shared UI primitives; every visible operational control must work. Do not fabricate live data or change backend behavior for visual work.
- Preserve existing working features and the 100-concurrent-user target; do not claim capacity without measured evidence.
