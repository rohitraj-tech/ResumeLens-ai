import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import mongoose from 'mongoose';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { AppError } from '../../shared/errors/AppError.js';
import { Resume, ResumeVersion, JobDescription, Draft } from './document.models.js';
import { prepareResume } from './document.utils.js';
import { parseDocument } from './parser.js';
import { withResumeOperation } from '../versions/resume-lock.js';
import { deleteSuggestionCaches } from '../improvements/suggestion-cache.js';

const missing = () => new AppError('Resource not found.', { statusCode: 404, code: 'NOT_FOUND' });
const idParam = (id) => {
  if (!mongoose.isValidObjectId(id)) throw missing();
  return id;
};
const pagination = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    page: z.coerce.number().int().min(1).max(10000).default(1)
  })
  .strict();
const cleanName = z.string().trim().min(1).max(160);
function duplicate(error) {
  if (error.code === 11000)
    throw new AppError('This resume already exists in your library.', {
      statusCode: 409,
      code: 'DUPLICATE_RESUME'
    });
  throw error;
}

export function createDocumentRouter({ config }) {
  const router = Router();
  const auth = requireAuth(createAuthService({ config }));
  const csrf = requireCsrf(config);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.RESUME_FILE_MAX_BYTES, files: 1, fields: 0, parts: 1 }
  });
  const resumeSchema = z
    .object({ name: cleanName, text: z.string().max(config.RESUME_TEXT_MAX_CHARS * 2) })
    .strict();
  const jobSchema = z
    .object({
      title: cleanName,
      company: cleanName,
      description: z.string().trim().min(1).max(config.JOB_TEXT_MAX_CHARS),
      preferredSkills: z.array(z.string().trim().min(1).max(80)).max(50).default([])
    })
    .strict();
  const draftSchema = z
    .object({
      resumeName: z.string().max(160),
      resumeText: z.string().max(config.RESUME_TEXT_MAX_CHARS),
      jobTitle: z.string().max(160),
      company: z.string().max(160),
      jobDescription: z.string().max(config.JOB_TEXT_MAX_CHARS),
      preferredSkills: z.string().max(4000)
    })
    .strict();
  router.use(auth, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use((req, res, next) =>
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? csrf(req, res, next) : next()
  );
  router.get('/document-limits', (_req, res) =>
    res.json({
      fileBytes: config.RESUME_FILE_MAX_BYTES,
      resumeChars: config.RESUME_TEXT_MAX_CHARS,
      jobChars: config.JOB_TEXT_MAX_CHARS,
      pageSize: 50
    })
  );
  router.post(
    '/resumes/extract',
    (req, res, next) =>
      upload.single('file')(req, res, (error) => {
        if (error)
          return next(
            new AppError(
              error.code === 'LIMIT_FILE_SIZE'
                ? 'File exceeds the upload size limit.'
                : 'Invalid upload.',
              { statusCode: error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, code: 'INVALID_UPLOAD' }
            )
          );
        next();
      }),
    async (req, res) => {
      const extracted = prepareResume(
        await parseDocument(req.file, config),
        config.RESUME_TEXT_MAX_CHARS
      );
      const duplicateResume = await Resume.findOne({
        owner: req.auth.user.id,
        contentHash: extracted.contentHash
      }).select('_id name');
      res.json({
        ...extracted,
        duplicate: duplicateResume ? { id: duplicateResume.id, name: duplicateResume.name } : null
      });
    }
  );
  router.get('/resumes', async (req, res) => {
    const { limit, page } = pagination.parse(req.query);
    const items = await Resume.find({ owner: req.auth.user.id })
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-text');
    res.json({ items, page, limit });
  });
  router.post('/resumes', async (req, res) => {
    const data = resumeSchema.parse(req.body);
    const prepared = prepareResume(data.text, config.RESUME_TEXT_MAX_CHARS);
    let resume;
    try {
      resume = await Resume.create({ owner: req.auth.user.id, name: data.name, ...prepared });
    } catch (error) {
      if (error.code === 11000) {
        const existing = await Resume.findOne({
          owner: req.auth.user.id,
          contentHash: prepared.contentHash
        })
          .select('_id name')
          .lean();
        if (existing)
          throw new AppError('This resume already exists in your library.', {
            statusCode: 409,
            code: 'DUPLICATE_RESUME',
            details: { resumeId: String(existing._id), name: existing.name }
          });
      }
      duplicate(error);
    }
    try {
      await ResumeVersion.create({ owner: req.auth.user.id, resume: resume.id, ...prepared });
    } catch (error) {
      await Resume.deleteOne({ _id: resume.id, owner: req.auth.user.id });
      throw error;
    }
    res.status(201).json({ resume });
  });
  router.get('/resumes/:id', async (req, res) => {
    const resume = await Resume.findOne({ _id: idParam(req.params.id), owner: req.auth.user.id });
    if (!resume) throw missing();
    res.json({ resume });
  });
  router.put('/resumes/:id', async (req, res) => {
    const data = resumeSchema.parse(req.body);
    const prepared = prepareResume(data.text, config.RESUME_TEXT_MAX_CHARS);
    const filter = { _id: idParam(req.params.id), owner: req.auth.user.id };
    const resume = await withResumeOperation(req.auth.user.id, filter._id, async () => {
      let resume;
      try {
        resume = await Resume.findOneAndUpdate(
          filter,
          { name: data.name, ...prepared },
          { new: true, runValidators: true }
        );
      } catch (error) {
        duplicate(error);
      }
      if (!resume) throw missing();
      await ResumeVersion.create({ owner: req.auth.user.id, resume: resume.id, ...prepared });
      return resume;
    });
    res.json({ resume });
  });
  router.delete('/resumes/:id', async (req, res) => {
    const filter = { _id: idParam(req.params.id), owner: req.auth.user.id };
    const resume = await Resume.findOneAndUpdate(
      {
        ...filter,
        deleting: { $ne: true },
        $or: [{ versionOperations: 0 }, { versionOperations: { $exists: false } }]
      },
      { $set: { deleting: true } },
      { new: true }
    );
    if (!resume) {
      if (!(await Resume.exists(filter))) throw missing();
      throw new AppError('Resume is being used by another operation. Try again.', {
        statusCode: 409,
        code: 'RESUME_BUSY'
      });
    }
    if (
      await ResumeVersion.exists({
        resume: resume.id,
        owner: req.auth.user.id,
        analysisCount: { $gt: 0 },
        deletedAt: null
      })
    ) {
      await Resume.updateOne(filter, { $set: { deleting: false } });
      throw new AppError('Delete associated version analyses before deleting this resume.', {
        statusCode: 409,
        code: 'VERSION_IN_USE'
      });
    }
    const versionIds = await ResumeVersion.find({
      resume: resume.id,
      owner: req.auth.user.id
    }).distinct('_id');
    await deleteSuggestionCaches(req.auth.user.id, versionIds);
    await Resume.deleteOne(filter);
    await ResumeVersion.deleteMany({ resume: resume.id, owner: req.auth.user.id });
    res.status(204).end();
  });
  router.get('/jobs', async (req, res) => {
    const { limit, page } = pagination.parse(req.query);
    const items = await JobDescription.find({ owner: req.auth.user.id })
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-description');
    res.json({ items, page, limit });
  });
  router.post('/jobs', async (req, res) => {
    const job = await JobDescription.create({
      ...jobSchema.parse(req.body),
      owner: req.auth.user.id
    });
    res.status(201).json({ job });
  });
  router.get('/jobs/:id', async (req, res) => {
    const job = await JobDescription.findOne({
      _id: idParam(req.params.id),
      owner: req.auth.user.id
    });
    if (!job) throw missing();
    res.json({ job });
  });
  router.put('/jobs/:id', async (req, res) => {
    const job = await JobDescription.findOneAndUpdate(
      { _id: idParam(req.params.id), owner: req.auth.user.id },
      jobSchema.parse(req.body),
      { new: true, runValidators: true }
    );
    if (!job) throw missing();
    res.json({ job });
  });
  router.delete('/jobs/:id', async (req, res) => {
    const job = await JobDescription.findOneAndDelete({
      _id: idParam(req.params.id),
      owner: req.auth.user.id
    });
    if (!job) throw missing();
    res.status(204).end();
  });
  router.get('/draft', async (req, res) => {
    const draft = await Draft.findOne({ owner: req.auth.user.id });
    res.json({ draft });
  });
  router.put('/draft', async (req, res) => {
    const draft = await Draft.findOneAndUpdate(
      { owner: req.auth.user.id },
      { ...draftSchema.parse(req.body), owner: req.auth.user.id },
      { upsert: true, new: true, runValidators: true }
    );
    res.json({ draft });
  });
  router.delete('/draft', async (req, res) => {
    await Draft.deleteOne({ owner: req.auth.user.id });
    res.status(204).end();
  });
  return router;
}
