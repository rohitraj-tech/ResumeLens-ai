import { AnalysisJob } from './job.models.js';
import { listDurableAdmissions } from '../../integrations/queue/durable-admission.js';

export async function findOwnedJob({
  id,
  owner,
  findRecord = (jobId, userId) =>
    AnalysisJob.findOne({ _id: jobId, owner: userId })
      .select(
        'status cancelRequested analysisId errorCode attempts resumeId resumeVersionId jobDescriptionId createdAt updatedAt'
      )
      .lean(),
  listPending = listDurableAdmissions
}) {
  const first = await findRecord(id, owner);
  if (first) return first;
  const pending = (await listPending()).find(
    (entry) => entry.owner === owner && entry.jobId === id
  );
  if (pending)
    return {
      _id: pending.jobId,
      status: 'initializing',
      resumeId: pending.resumeId,
      resumeVersionId: pending.resumeVersionId,
      jobDescriptionId: pending.jobDescriptionId,
      createdAt: pending.acceptedAt
    };
  // The worker can create a terminal record and remove the outbox entry between reads.
  return findRecord(id, owner);
}
