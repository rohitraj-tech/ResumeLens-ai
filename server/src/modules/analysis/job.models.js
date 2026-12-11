import mongoose from 'mongoose';

// The Mongo record is intended as the durable source for job recovery; no resume text is stored here.
const analysisJobSchema = new mongoose.Schema(
  {
    _id: String,
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    resumeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    resumeVersionId: mongoose.Schema.Types.ObjectId,
    jobDescriptionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    fingerprint: { type: String, required: true },
    resumeHash: { type: String, required: true },
    jobHash: { type: String, required: true },
    status: {
      type: String,
      enum: ['initializing', 'queued', 'running', 'validating', 'completed', 'failed', 'cancelled'],
      required: true
    },
    consent: { type: Boolean, default: false },
    cancelRequested: { type: Boolean, default: false },
    strategy: { type: String, enum: ['grouped', 'sequential'], required: true },
    analysisId: mongoose.Schema.Types.ObjectId,
    errorCode: String,
    attempts: { type: Number, default: 0 },
    acceptedAt: Date,
    leaseUntil: Date,
    executionToken: String
  },
  { timestamps: true }
);
analysisJobSchema.index({ owner: 1, createdAt: -1 });
analysisJobSchema.index({ status: 1, updatedAt: 1 });
export const AnalysisJob =
  mongoose.models.AnalysisJob || mongoose.model('AnalysisJob', analysisJobSchema);
