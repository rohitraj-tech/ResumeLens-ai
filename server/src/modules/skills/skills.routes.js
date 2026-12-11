import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { Analysis } from '../analysis/analysis.models.js';
import { AppError } from '../../shared/errors/AppError.js';

const learningSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    skillKey: { type: String, required: true, maxlength: 120 },
    label: { type: String, required: true, maxlength: 120 },
    completed: { type: Boolean, default: false }
  },
  { timestamps: true }
);
learningSchema.index({ owner: 1, skillKey: 1 }, { unique: true });
const LearningTask = mongoose.models.LearningTask || mongoose.model('LearningTask', learningSchema);
const id = z.string().regex(/^[a-f\d]{24}$/i);
export function createSkillsRouter({ config }) {
  const router = Router();
  router.use(requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/skill-intelligence/:analysisId', async (req, res) => {
    const analysis = await Analysis.findOne({
      _id: id.parse(req.params.analysisId),
      owner: req.auth.user.id
    });
    if (!analysis)
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const requirements = analysis.result.requirements || [];
    const keys = [...new Set(requirements.map((item) => item.normalizedSkill))];
    const tasks = await LearningTask.find({ owner: req.auth.user.id, skillKey: { $in: keys } });
    res.json({ analysisId: analysis.id, provider: analysis.provider, requirements, tasks });
  });
  router.put('/learning-tasks', requireCsrf(config), async (req, res) => {
    const data = z
      .object({ analysisId: id, skillKey: z.string().min(1).max(120), completed: z.boolean() })
      .strict()
      .parse(req.body);
    const analysis = await Analysis.findOne({ _id: data.analysisId, owner: req.auth.user.id });
    if (!analysis)
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const requirement = (analysis.result.requirements || []).find(
      (item) => item.normalizedSkill === data.skillKey
    );
    if (!requirement)
      throw new AppError('Skill not found in this analysis.', {
        statusCode: 404,
        code: 'NOT_FOUND'
      });
    const filter = { owner: req.auth.user.id, skillKey: requirement.normalizedSkill };
    const update = {
      $set: { label: requirement.skill, completed: data.completed },
      $setOnInsert: filter
    };
    let task;
    try {
      task = await LearningTask.findOneAndUpdate(filter, update, {
        upsert: true,
        new: true,
        runValidators: true
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      task = await LearningTask.findOneAndUpdate(
        filter,
        { $set: update.$set },
        { new: true, runValidators: true }
      );
      if (!task) throw error;
    }
    res.json({ task });
  });
  return router;
}
