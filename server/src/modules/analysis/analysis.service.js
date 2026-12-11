import { createHash } from 'node:crypto';
import { AppError } from '../../shared/errors/AppError.js';
import { Resume, ResumeVersion, JobDescription } from '../documents/document.models.js';
import { Analysis, AIExecution } from './analysis.models.js';
import { reserveQuota, recordUsage } from './quota.service.js';
import { redactContact, validateAnalysis } from './analysis.validation.js';
import { createGeminiProvider, PROMPT_VERSION } from '../../integrations/ai/gemini.provider.js';
import { createMockProvider } from '../../integrations/ai/mock.provider.js';
import { calculateScore } from './scoring.js';
import { executeAnalysisStrategy } from '../../integrations/ai/analysis-strategy.js';
import { withResumeOperation } from '../versions/resume-lock.js';

export function getProvider(config) {
  return config.AI_PROVIDER === 'gemini' ? createGeminiProvider(config) : createMockProvider();
}
export async function generateWithTimeout(provider, input, timeoutMs) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new AppError('AI request timed out. Your inputs are still saved.', {
          statusCode: 504,
          code: 'AI_TIMEOUT'
        })
      );
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      provider.generate({ ...input, signal: controller.signal }),
      timeout
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function runAnalysis({
  owner,
  resumeId,
  resumeVersionId,
  jobId,
  consent,
  config,
  correlationId,
  backgroundJobId,
  expectedResumeHash,
  expectedJobHash,
  onValidating,
  queueWaitMs
}) {
  if (backgroundJobId) {
    const completed = await Analysis.findOne({ owner, backgroundJobId });
    if (completed) return completed;
  }
  const [resume, job] = await Promise.all([
    Resume.findOne({ _id: resumeId, owner }),
    JobDescription.findOne({ _id: jobId, owner })
  ]);
  if (!resume || !job)
    throw new AppError('Resume or job description not found.', {
      statusCode: 404,
      code: 'NOT_FOUND'
    });
  const provider = getProvider(config);
  if (provider.name === 'gemini' && consent !== true)
    throw new AppError('Your consent is required before sending data to Gemini.', {
      statusCode: 400,
      code: 'AI_CONSENT_REQUIRED'
    });
  let version;
  if (resumeVersionId) {
    version = await withResumeOperation(owner, resumeId, () =>
      ResumeVersion.findOneAndUpdate(
        { _id: resumeVersionId, resume: resumeId, owner, deletedAt: null },
        { $inc: { analysisCount: 1 } },
        { new: true }
      )
    );
    if (!version)
      throw new AppError('Resume version not found.', { statusCode: 404, code: 'NOT_FOUND' });
  }
  const events = [];
  if (Number.isFinite(queueWaitMs) && queueWaitMs >= 0)
    events.push({ stage: 'queue_waiting', durationMs: queueWaitMs, status: 'completed' });
  const mark = (stage, startedAt, status = 'completed') =>
    events.push({
      stage,
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      status
    });
  const normalizationStarted = performance.now();
  const resumeText = version?.text ?? resume.text;
  const hash = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
  if (
    (expectedResumeHash && hash(resumeText) !== expectedResumeHash) ||
    (expectedJobHash && hash(job.description) !== expectedJobHash)
  ) {
    if (version)
      await ResumeVersion.updateOne(
        { _id: version._id, owner, analysisCount: { $gt: 0 } },
        { $inc: { analysisCount: -1 } }
      );
    throw new AppError('Saved inputs changed after submission. Submit a new analysis.', {
      statusCode: 409,
      code: 'INPUT_CHANGED'
    });
  }
  const sentResume = redactContact(resumeText);
  const sentJob = redactContact(job.description);
  const input = { resume: sentResume, job: sentJob };
  mark('input_normalization', normalizationStarted);
  const started = Date.now();
  let execution;
  try {
    execution = await AIExecution.create({
      owner,
      provider: provider.name,
      model: provider.model,
      promptVersion: PROMPT_VERSION,
      status: 'running',
      resumeId,
      resumeVersionId,
      jobId,
      jobTitle: job.title,
      company: job.company,
      jobTitleSearch: job.title.normalize('NFKC').trim().toLowerCase(),
      companySearch: job.company.normalize('NFKC').trim().toLowerCase(),
      correlationId,
      consent: provider.name === 'gemini' ? consent : false
    });
  } catch (error) {
    if (version)
      await ResumeVersion.updateOne(
        { _id: version._id, owner, analysisCount: { $gt: 0 } },
        { $inc: { analysisCount: -1 } }
      );
    throw error;
  }
  let analysisSaved = false;
  const providerCalls = [];
  try {
    const estimate =
      provider.name === 'mock'
        ? 0
        : Buffer.byteLength(JSON.stringify(input), 'utf8') + config.AI_MAX_OUTPUT_TOKENS + 32000;
    let result;
    const attempts = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await executeAnalysisStrategy({
          provider,
          strategy: config.AI_STRATEGY || 'grouped',
          maxOutputBytes: config.AI_MAX_OUTPUT_BYTES,
          onValidation: ({ durationMs, status }) =>
            events.push({
              stage: 'output_schema_validation',
              durationMs: Math.round(durationMs * 100) / 100,
              status
            }),
          ...input,
          invoke: async (adapter, taskInput) => {
            const quotaId = await reserveQuota({
              provider: provider.name,
              estimatedTokens: estimate,
              config
            });
            const userQuota = await reserveQuota({
              provider: `${provider.name}:user:${owner}`,
              estimatedTokens: estimate,
              config: {
                ...config,
                AI_DAILY_REQUEST_CAP:
                  config.AI_USER_DAILY_REQUEST_CAP ?? config.AI_DAILY_REQUEST_CAP,
                AI_DAILY_TOKEN_CAP: config.AI_USER_DAILY_TOKEN_CAP ?? config.AI_DAILY_TOKEN_CAP
              }
            });
            const callStarted = Date.now();
            const eventStarted = performance.now();
            let value;
            try {
              value = await generateWithTimeout(adapter, taskInput, config.AI_TIMEOUT_MS);
            } catch (error) {
              mark('provider_request', eventStarted, 'failed');
              providerCalls.push({
                task: taskInput.task,
                durationMs: Date.now() - callStarted,
                usage: null,
                status: 'failed'
              });
              throw error;
            }
            mark('provider_request', eventStarted);
            providerCalls.push({
              task: taskInput.task,
              durationMs: Date.now() - callStarted,
              usage: value.usage ?? null,
              status: 'completed'
            });
            await Promise.all([
              recordUsage(quotaId, value.usage?.totalTokens),
              recordUsage(userQuota, value.usage?.totalTokens)
            ]);
            return value;
          }
        });
        attempts.push(response.metrics);
        if (onValidating) await onValidating();
        const validationStarted = performance.now();
        try {
          result = validateAnalysis(response.text, {
            resumeText,
            jobText: job.description,
            sentResume,
            sentJob,
            maxBytes: config.AI_MAX_OUTPUT_BYTES
          });
          mark('evidence_verification', validationStarted);
        } catch (error) {
          mark('evidence_verification', validationStarted, 'failed');
          throw error;
        }
        break;
      } catch (error) {
        if (error.code !== 'AI_INVALID_OUTPUT' || attempt === 1) throw error;
      }
    }
    const scoreStarted = performance.now();
    const scoring = calculateScore({
      result,
      resumeText: sentResume,
      jobText: sentJob,
      weights: config.SCORING_WEIGHTS
    });
    mark('score_calculation', scoreStarted);
    const persistenceStarted = performance.now();
    let analysis;
    try {
      analysis = await Analysis.create({
        owner,
        resumeId,
        resumeVersionId,
        ...(backgroundJobId ? { backgroundJobId } : {}),
        jobId,
        jobTitle: job.title,
        company: job.company,
        jobTitleSearch: job.title.normalize('NFKC').trim().toLowerCase(),
        companySearch: job.company.normalize('NFKC').trim().toLowerCase(),
        resumeHash: createHash('sha256').update(resumeText).digest('hex'),
        provider: provider.name,
        model: provider.model,
        promptVersion: PROMPT_VERSION,
        resumeSnapshot: sentResume,
        jobSnapshot: sentJob,
        scoring,
        result
      });
    } catch (error) {
      if (error?.code !== 11000 || !backgroundJobId) throw error;
      const existing = await Analysis.findOne({ owner, backgroundJobId });
      if (!existing) throw error;
      if (version)
        await ResumeVersion.updateOne(
          { _id: version._id, owner, analysisCount: { $gt: 0 } },
          { $inc: { analysisCount: -1 } }
        );
      analysisSaved = true;
      await AIExecution.updateOne(
        { _id: execution.id, owner },
        {
          status: 'completed',
          analysisId: existing.id,
          durationMs: Date.now() - started,
          events,
          usage: { providerCalls }
        }
      );
      return existing;
    }
    analysisSaved = true;
    mark('analysis_persistence', persistenceStarted);
    await AIExecution.updateOne(
      { _id: execution.id, owner },
      {
        status: 'completed',
        analysisId: analysis.id,
        durationMs: Date.now() - started,
        events,
        usage: { attempts, providerCalls }
      }
    );
    return analysis;
  } catch (error) {
    if (version && !analysisSaved)
      await ResumeVersion.updateOne(
        { _id: version._id, owner, analysisCount: { $gt: 0 } },
        { $inc: { analysisCount: -1 } }
      );
    const safeError =
      error instanceof AppError
        ? error
        : error?.status === 429
          ? new AppError('The AI provider quota is exhausted. Your inputs are still saved.', {
              statusCode: 429,
              code: 'AI_PROVIDER_QUOTA'
            })
          : new AppError('AI analysis could not be completed. Please retry.', {
              statusCode: 502,
              code: 'AI_PROVIDER_FAILED'
            });
    await AIExecution.updateOne(
      { _id: execution.id, owner },
      {
        status: safeError.code === 'JOB_CANCELLED' ? 'cancelled' : 'failed',
        durationMs: Date.now() - started,
        errorCode: safeError.code,
        events,
        usage: { providerCalls }
      }
    );
    throw safeError;
  }
}
