import { Resume } from '../documents/document.models.js';
import { AppError } from '../../shared/errors/AppError.js';

export async function withResumeOperation(owner, resumeId, action) {
  const resume = await Resume.findOneAndUpdate(
    { _id: resumeId, owner, deleting: { $ne: true } },
    { $inc: { versionOperations: 1 } },
    { new: true }
  );
  if (!resume)
    throw new AppError('Resume is unavailable or being deleted.', {
      statusCode: 409,
      code: 'RESUME_BUSY'
    });
  try {
    return await action();
  } finally {
    await Resume.updateOne(
      { _id: resumeId, owner, versionOperations: { $gt: 0 } },
      { $inc: { versionOperations: -1 } }
    );
  }
}
