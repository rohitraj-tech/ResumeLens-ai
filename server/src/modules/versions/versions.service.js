import { AppError } from '../../shared/errors/AppError.js';
import { Resume, ResumeVersion } from '../documents/document.models.js';
import { prepareResume } from '../documents/document.utils.js';
import { withResumeOperation } from './resume-lock.js';
import { Analysis } from '../analysis/analysis.models.js';
import { deleteSuggestionCaches } from '../improvements/suggestion-cache.js';

const missing = () =>
  new AppError('Resume or version not found.', { statusCode: 404, code: 'NOT_FOUND' });
export async function createVersion(args) {
  return withResumeOperation(args.owner, args.resumeId, () => createVersionUnlocked(args));
}
async function createVersionUnlocked({
  owner,
  resumeId,
  parentId,
  expectedHash,
  text,
  label,
  changeSummary,
  maxChars
}) {
  const resume = await Resume.findOne({ _id: resumeId, owner });
  if (!resume) throw missing();
  // A child reservation and deletion both update the same parent document atomically.
  const parent = await ResumeVersion.findOneAndUpdate(
    { _id: parentId, resume: resumeId, owner, deletedAt: null, contentHash: expectedHash },
    { $inc: { childCount: 1 } },
    { new: true }
  );
  if (!parent)
    throw new AppError(
      'The selected parent is unavailable or has changed. Refresh and try again.',
      { statusCode: 409, code: 'VERSION_CONFLICT' }
    );
  try {
    const prepared = prepareResume(text, maxChars);
    return await ResumeVersion.create({
      owner,
      resume: resumeId,
      parentVersion: parent._id,
      label,
      changeSummary,
      ...prepared
    });
  } catch (error) {
    await ResumeVersion.updateOne(
      { _id: parent._id, owner, childCount: { $gt: 0 } },
      { $inc: { childCount: -1 } }
    );
    throw error;
  }
}
export async function deleteVersion(args) {
  return withResumeOperation(args.owner, args.resumeId, () => deleteVersionUnlocked(args));
}
async function deleteVersionUnlocked({ owner, resumeId, versionId }) {
  const current = await ResumeVersion.findOne({
    _id: versionId,
    owner,
    resume: resumeId,
    deletedAt: null
  });
  if (!current) throw missing();
  const resume = await Resume.findOne({ _id: resumeId, owner });
  if (!resume) throw missing();
  if (resume.contentHash === current.contentHash)
    throw new AppError('The current resume content cannot be deleted as a version.', {
      statusCode: 409,
      code: 'VERSION_IN_USE'
    });
  if (await Analysis.exists({ owner, resumeId, resumeHash: current.contentHash }))
    throw new AppError('Delete associated analyses before deleting this version.', {
      statusCode: 409,
      code: 'VERSION_IN_USE'
    });
  const deleted = await ResumeVersion.findOneAndUpdate(
    {
      _id: versionId,
      owner,
      resume: resumeId,
      deletedAt: null,
      $and: [
        { $or: [{ childCount: 0 }, { childCount: { $exists: false } }] },
        { $or: [{ analysisCount: 0 }, { analysisCount: { $exists: false } }] },
        { $or: [{ suggestionOperations: 0 }, { suggestionOperations: { $exists: false } }] }
      ]
    },
    { $set: { deletedAt: new Date() }, $unset: { text: '', sections: '', contentHash: '' } },
    { new: false }
  );
  if (!deleted)
    throw new AppError('A version with child versions or analyses cannot be deleted.', {
      statusCode: 409,
      code: 'VERSION_IN_USE'
    });
  await deleteSuggestionCaches(owner, [deleted._id]);
  if (deleted.parentVersion)
    await ResumeVersion.updateOne(
      { _id: deleted.parentVersion, owner, childCount: { $gt: 0 } },
      { $inc: { childCount: -1 } }
    );
}
