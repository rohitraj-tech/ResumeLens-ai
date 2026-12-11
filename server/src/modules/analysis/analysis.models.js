import mongoose from 'mongoose';
const owner = { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true };
const analysisSchema = new mongoose.Schema(
  {
    owner,
    resumeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    resumeVersionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion' },
    backgroundJobId: String,
    jobId: { type: mongoose.Schema.Types.ObjectId, required: true },
    jobTitle: String,
    company: String,
    jobTitleSearch: String,
    companySearch: String,
    resumeHash: { type: String, required: true },
    provider: String,
    model: String,
    promptVersion: String,
    resumeSnapshot: { type: String, select: false },
    jobSnapshot: { type: String, select: false },
    scoring: mongoose.Schema.Types.Mixed,
    result: { type: mongoose.Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);
analysisSchema.index({ owner: 1, createdAt: -1 });
analysisSchema.index({ owner: 1, jobTitleSearch: 1 });
analysisSchema.index({ owner: 1, companySearch: 1 });
analysisSchema.index({ owner: 1, 'scoring.total': -1, _id: -1 });
analysisSchema.index(
  { backgroundJobId: 1 },
  { unique: true, partialFilterExpression: { backgroundJobId: { $type: 'string' } } }
);
const executionSchema = new mongoose.Schema(
  {
    owner,
    analysisId: mongoose.Schema.Types.ObjectId,
    resumeId: mongoose.Schema.Types.ObjectId,
    resumeVersionId: mongoose.Schema.Types.ObjectId,
    jobId: mongoose.Schema.Types.ObjectId,
    jobTitle: String,
    company: String,
    jobTitleSearch: String,
    companySearch: String,
    provider: String,
    model: String,
    promptVersion: String,
    status: String,
    durationMs: Number,
    correlationId: String,
    events: [mongoose.Schema.Types.Mixed],
    usage: mongoose.Schema.Types.Mixed,
    errorCode: String,
    consent: Boolean
  },
  { timestamps: true }
);
executionSchema.index({ owner: 1, createdAt: -1 });
executionSchema.index({ owner: 1, status: 1, createdAt: -1 });
executionSchema.index({ owner: 1, status: 1, jobTitleSearch: 1 });
executionSchema.index({ owner: 1, status: 1, companySearch: 1 });
const quotaSchema = new mongoose.Schema({
  _id: String,
  requests: { type: Number, default: 0 },
  reservedTokens: { type: Number, default: 0 },
  actualTokens: { type: Number, default: 0 },
  expiresAt: { type: Date, index: { expires: 0 } }
});
export const Analysis = mongoose.models.Analysis || mongoose.model('Analysis', analysisSchema);
export const AIExecution =
  mongoose.models.AIExecution || mongoose.model('AIExecution', executionSchema);
export const AIQuota = mongoose.models.AIQuota || mongoose.model('AIQuota', quotaSchema);
