import mongoose from 'mongoose';
const owner = { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true };
const resumeSchema = new mongoose.Schema(
  {
    owner,
    name: { type: String, required: true, maxlength: 160 },
    contentHash: { type: String, required: true },
    text: { type: String, required: true },
    sections: [String],
    deleting: { type: Boolean, default: false },
    versionOperations: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);
resumeSchema.index({ owner: 1, contentHash: 1 }, { unique: true });
resumeSchema.index({ owner: 1, updatedAt: -1 });
const versionSchema = new mongoose.Schema(
  {
    owner,
    resume: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true },
    text: { type: String, required: true },
    contentHash: { type: String, required: true },
    sections: [String],
    label: { type: String, maxlength: 160 },
    parentVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion' },
    changeSummary: { type: String, maxlength: 500 },
    childCount: { type: Number, default: 0, min: 0 },
    analysisCount: { type: Number, default: 0, min: 0 },
    suggestionOperations: { type: Number, default: 0, min: 0 },
    deletedAt: Date
  },
  { timestamps: true }
);
versionSchema.index({ owner: 1, resume: 1, createdAt: -1 });
const jobSchema = new mongoose.Schema(
  {
    owner,
    title: { type: String, required: true, maxlength: 160 },
    company: { type: String, required: true, maxlength: 160 },
    description: { type: String, required: true },
    preferredSkills: [{ type: String, maxlength: 80 }]
  },
  { timestamps: true }
);
jobSchema.index({ owner: 1, updatedAt: -1 });
const draftSchema = new mongoose.Schema(
  {
    owner: { ...owner, unique: true },
    resumeName: String,
    resumeText: String,
    jobTitle: String,
    company: String,
    jobDescription: String,
    preferredSkills: String
  },
  { timestamps: true }
);
export const Resume = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
export const ResumeVersion =
  mongoose.models.ResumeVersion || mongoose.model('ResumeVersion', versionSchema);
export const JobDescription =
  mongoose.models.JobDescription || mongoose.model('JobDescription', jobSchema);
export const Draft = mongoose.models.Draft || mongoose.model('Draft', draftSchema);
