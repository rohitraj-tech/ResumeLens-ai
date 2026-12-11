import mongoose from 'mongoose';

// One bounded MongoDB document is the admission ledger and durable outbox.
// Its records must stay until their jobs have reached a persisted terminal state.
const entrySchema = new mongoose.Schema(
  {
    jobId: { type: String, required: true, maxlength: 128 },
    owner: { type: String, required: true, maxlength: 64 },
    fingerprint: { type: String, required: true, maxlength: 128 },
    resumeId: { type: String, required: true, maxlength: 64 },
    resumeVersionId: { type: String, maxlength: 64 },
    jobDescriptionId: { type: String, required: true, maxlength: 64 },
    resumeHash: { type: String, required: true, maxlength: 128 },
    jobHash: { type: String, required: true, maxlength: 128 },
    consent: { type: Boolean, required: true },
    strategy: { type: String, enum: ['grouped', 'sequential'], required: true },
    acceptedAt: { type: Date, required: true }
  },
  { _id: false }
);
const ledgerSchema = new mongoose.Schema(
  { _id: String, pending: { type: [entrySchema], default: [] } },
  { versionKey: false }
);
export const AdmissionLedger =
  mongoose.models.AdmissionLedger || mongoose.model('AdmissionLedger', ledgerSchema);
const ledgerId = 'analysis-admission-v1';

export async function reserveDurableAdmission({
  entry,
  userLimit,
  globalLimit,
  ledger = AdmissionLedger
}) {
  if (
    !Number.isInteger(globalLimit) ||
    globalLimit < 1 ||
    globalLimit > 1000 ||
    !Number.isInteger(userLimit) ||
    userLimit < 1 ||
    userLimit > 1000
  )
    throw new RangeError('Invalid durable admission limits.');
  try {
    await ledger.updateOne({ _id: ledgerId }, { $setOnInsert: { pending: [] } }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }
  const result = await ledger
    .findOneAndUpdate(
      {
        _id: ledgerId,
        pending: { $not: { $elemMatch: { owner: entry.owner, fingerprint: entry.fingerprint } } },
        'pending.jobId': { $ne: entry.jobId },
        $expr: {
          $and: [
            { $lt: [{ $size: '$pending' }, globalLimit] },
            {
              $lt: [
                {
                  $size: {
                    $filter: {
                      input: '$pending',
                      as: 'item',
                      cond: { $eq: ['$$item.owner', entry.owner] }
                    }
                  }
                },
                userLimit
              ]
            }
          ]
        }
      },
      { $push: { pending: entry } },
      { returnDocument: 'after', runValidators: true }
    )
    .lean();
  if (result) return { status: 'reserved', jobId: entry.jobId };
  const current = await ledger.findById(ledgerId).lean();
  const pending = current?.pending || [];
  const duplicate = pending.find(
    (item) => item.owner === entry.owner && item.fingerprint === entry.fingerprint
  );
  if (duplicate) return { status: 'duplicate', jobId: duplicate.jobId };
  if (pending.some((item) => item.jobId === entry.jobId))
    return { status: 'job_id_conflict', jobId: null };
  if (pending.length >= globalLimit) return { status: 'global_limit', jobId: null };
  if (pending.filter((item) => item.owner === entry.owner).length >= userLimit)
    return { status: 'user_limit', jobId: null };
  // Capacity may have changed between the atomic attempt and this diagnostic read.
  return { status: 'contended', jobId: null };
}

export async function releaseDurableAdmission({
  jobId,
  owner,
  fingerprint,
  ledger = AdmissionLedger
}) {
  const result = await ledger.updateOne(
    { _id: ledgerId },
    { $pull: { pending: { jobId, owner, fingerprint } } }
  );
  return result.modifiedCount === 1;
}

export async function listDurableAdmissions({ ledger = AdmissionLedger } = {}) {
  const record = await ledger.findById(ledgerId).lean();
  return record?.pending || [];
}
