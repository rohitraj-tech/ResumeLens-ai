import { outputSchema } from '../../modules/analysis/analysis.schema.js';
import { AppError } from '../../shared/errors/AppError.js';

// These are application-level grouped calls, not Google's asynchronous Batch API.
export async function executeAnalysisStrategy({
  provider,
  strategy,
  resume,
  job,
  invoke,
  onValidation,
  maxOutputBytes = 65536
}) {
  if (!['grouped', 'sequential'].includes(strategy))
    throw new Error('Unsupported analysis strategy.');
  const started = performance.now();
  const metrics = [];
  async function call(task, taskJob) {
    const start = performance.now();
    const response = await invoke(provider, { resume, job: taskJob, task });
    metrics.push({
      task,
      latencyMs: Math.round(performance.now() - start),
      usage: response.usage ?? null
    });
    const validationStarted = performance.now();
    try {
      if (Buffer.byteLength(response.text, 'utf8') > maxOutputBytes)
        throw new Error('Output too large');
      const result = outputSchema.parse(JSON.parse(response.text));
      onValidation?.({ durationMs: performance.now() - validationStarted, status: 'completed' });
      return result;
    } catch {
      onValidation?.({ durationMs: performance.now() - validationStarted, status: 'failed' });
      throw new AppError('AI returned an invalid response. Please retry.', {
        statusCode: 502,
        code: 'AI_INVALID_OUTPUT'
      });
    }
  }
  let result;
  if (strategy === 'grouped') result = await call('grouped', job);
  else {
    const resumeResult = await call('resume', '');
    const requirementsResult = await call('requirements', job);
    result = { ...resumeResult, requirements: requirementsResult.requirements };
  }
  return {
    text: JSON.stringify(result),
    metrics: {
      strategy,
      providerCalls: metrics.length,
      latencyMs: Math.round(performance.now() - started),
      calls: metrics
    }
  };
}
