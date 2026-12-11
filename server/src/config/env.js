import { config as loadDotenv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { DEFAULT_WEIGHTS } from '../modules/analysis/scoring.js';

loadDotenv({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });

const booleanFromEnvironment = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const scoringWeights = z.preprocess(
  (value) => {
    if (value === undefined || value === '') return DEFAULT_WEIGHTS;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  },
  z
    .object({
      required: z.number().min(0),
      experience: z.number().min(0),
      preferred: z.number().min(0),
      clarity: z.number().min(0),
      terminology: z.number().min(0)
    })
    .strict()
    .refine(
      (value) =>
        Math.abs(Object.values(value).reduce((sum, weight) => sum + weight, 0) - 1) < 0.000001,
      'Scoring weights must sum to 1.'
    )
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SERVE_CLIENT: booleanFromEnvironment,
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().url('MONGODB_URI must be a valid MongoDB connection URI.'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must contain at least 32 characters.'),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  RESUME_FILE_MAX_BYTES: z.coerce.number().int().min(1024).max(10_485_760).default(5_242_880),
  RESUME_TEXT_MAX_CHARS: z.coerce.number().int().min(100).max(100_000).default(30_000),
  JOB_TEXT_MAX_CHARS: z.coerce.number().int().min(100).max(100_000).default(20_000),
  PARSER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  PARSER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(4),
  AI_PROVIDER: z.enum(['mock', 'gemini']).default('mock'),
  AI_STRATEGY: z.enum(['grouped', 'sequential']).default('grouped'),
  AI_MODEL: z.string().min(1).max(120).default('gemini-2.5-flash-lite'),
  GEMINI_API_KEY: z.string().optional(),
  AI_FREE_TIER_CONFIRMED: booleanFromEnvironment,
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(256).max(8192).default(2048),
  AI_MAX_OUTPUT_BYTES: z.coerce.number().int().min(1024).max(262144).default(65536),
  AI_DAILY_REQUEST_CAP: z.coerce.number().int().min(0).max(10000).default(10),
  AI_DAILY_TOKEN_CAP: z.coerce.number().int().min(0).max(10000000).default(100000),
  AI_USER_DAILY_REQUEST_CAP: z.coerce.number().int().min(0).max(10000).default(5),
  AI_USER_DAILY_TOKEN_CAP: z.coerce.number().int().min(0).max(10000000).default(100000),
  QUEUE_REDIS_URL: z
    .string()
    .url()
    .refine(
      (value) => URL.canParse(value) && ['redis:', 'rediss:'].includes(new URL(value).protocol),
      'Must use redis or rediss.'
    )
    .default('redis://127.0.0.1:6379'),
  QUEUE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/)
    .default('resume-analysis'),
  CACHE_REDIS_URL: z
    .string()
    .url()
    .refine(
      (value) => URL.canParse(value) && ['redis:', 'rediss:'].includes(new URL(value).protocol),
      'Must use redis or rediss.'
    )
    .default('redis://127.0.0.1:6380'),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  USER_PENDING_LIMIT: z.coerce.number().int().min(1).max(1000).default(3),
  GLOBAL_PENDING_LIMIT: z.coerce.number().int().min(1).max(1000).default(100),
  MONGODB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(1).max(604800).default(86400),
  JOB_TRANSIENT_RETRIES: z.coerce.number().int().min(0).max(10).default(2),
  SCORING_WEIGHTS: scoringWeights,
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    )
    .refine((origins) => origins.every((origin) => z.string().url().safeParse(origin).success), {
      message: 'CORS_ORIGIN must contain one or more valid URLs.'
    }),
  REQUEST_BODY_LIMIT: z
    .string()
    .regex(/^\d+(kb|mb)$/i, 'REQUEST_BODY_LIMIT must look like 1mb.')
    .default('1mb'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).default(900_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(200),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  LOG_PRETTY: booleanFromEnvironment,
  TRUST_PROXY: booleanFromEnvironment
});

export function loadConfig(source = process.env) {
  const parsed = environmentSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration. ${details}`);
  }

  return Object.freeze({
    ...parsed.data,
    isProduction: parsed.data.NODE_ENV === 'production'
  });
}
