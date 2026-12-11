# ADR 0002: Provider boundary and evidence verification

Status: accepted with limitations. Gemini and deterministic mock use a common provider boundary, bounded requests and schema validation. Resume/job text is untrusted, contact masking is best effort, and quoted evidence must occur in the snapshot. This enables explainable results and offline tests. A model-only score was rejected because it is not reproducible; deterministic scoring is separate. Quote matching does not prove ability, and free-tier access and live Gemini have not been verified.
