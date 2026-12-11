# Database design

MongoDB models are defined alongside features. Ownership uses authenticated user IDs, not caller-supplied IDs; owner-scoped queries return 404 for inaccessible resources. Timestamps and indexes support bounded lists and common queries. Read `server/src/modules/*/*.models.js` for exact fields and indexes.

| Data                                   | Purpose and relationship                                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User, Session                          | bcrypt password hash, credential version and revocable expiring session; password hashes are not returned.                                                |
| Resume, ResumeVersion                  | Owner-owned normalized resume text, hash and section labels; versions have parent links, counts and immutable text snapshots. Originals are not retained. |
| JobDescription, Draft                  | Owner-owned job inputs and resumable workflow draft.                                                                                                      |
| Analysis, AIExecution                  | Owner-owned contact-masked input snapshots, validated output, estimated score and safe timing/provider metadata.                                          |
| AnalysisJob, AdmissionLedger           | Job state and bounded durable acceptance metadata for queue recovery; a unique background-job ID prevents duplicate analyses.                             |
| AIQuota, SuggestionCache, LearningTask | Quota reservations, TTL-limited suggestion references and self-reported learning progress.                                                                |

MongoDB standalone writes spanning multiple collections are not transactional; interrupted version/deletion/execution operations can leave partial state. Full account deletion is not implemented. Index creation must complete before a worker starts. Consult `REPORTS_AND_SETTINGS.md` and `SECURITY_REVIEW.md` for retention and unresolved issues.
