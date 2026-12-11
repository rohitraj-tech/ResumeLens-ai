# ADR 0003: Separate durable queue and disposable cache

Status: accepted locally, implementation incomplete. MongoDB admission metadata plus BullMQ on AOF/noeviction Valkey support recoverable background jobs. A different bounded, evicting Valkey instance handles cache references. A single evicting instance was rejected because job data/locks could be removed; an in-memory queue was rejected because restarts lose accepted work. This costs memory and requires recovery testing; current free cloud options have not met the same durability and isolation requirements.
