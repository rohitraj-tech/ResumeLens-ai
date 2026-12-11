# Scoring engine

The pure scoring implementation is `server/src/modules/analysis/scoring.js`. It computes an **estimated job-match score**, never an ATS certification or hiring probability. Its default weights are 40% required coverage, 25% project/experience evidence, 15% preferred coverage, 10% structure and 10% role terminology. Missing components are excluded and available weights renormalized. Aliases, duplicates, evidence, repeated keywords and unsupported claims are considered as implemented in the source. See [SCORING.md](SCORING.md) for formulas, boundary behavior and version identifiers.

Identical validated inputs and configuration produce the same score. Interpretation depends on extracted and validated inputs; mock results are not a real model evaluation. Tests cover boundaries and missing requirements, but a score cannot establish competence or predict hiring.
