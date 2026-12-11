# ADR 0001: Feature-based modular monolith

Status: accepted. A single Express app groups routes, services and models by feature, with a React client. This fits a small portfolio and permits local debugging without network boundaries. Microservices were considered but add deployment, credentials and data-consistency costs. The trade-off is shared process resources; workers are a separate process only for bounded background work. Split services only when measured operational needs justify it.
