import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

const requiredEnvironment = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/resumelens_test',
  JWT_SECRET: 'test-only-secret-with-at-least-32-characters'
};

describe('environment configuration', () => {
  it('converts the default trust-proxy value to a boolean', () => {
    const config = loadConfig(requiredEnvironment);

    expect(config.TRUST_PROXY).toBe(false);
  });

  it('converts an explicit true trust-proxy value to a boolean', () => {
    const config = loadConfig({ ...requiredEnvironment, TRUST_PROXY: 'true' });

    expect(config.TRUST_PROXY).toBe(true);
  });
  it('validates configurable scoring weights', () => {
    const config = loadConfig({
      ...requiredEnvironment,
      SCORING_WEIGHTS: '{"required":1,"experience":0,"preferred":0,"clarity":0,"terminology":0}'
    });
    expect(config.SCORING_WEIGHTS.required).toBe(1);
    expect(() => loadConfig({ ...requiredEnvironment, SCORING_WEIGHTS: '{"required":1}' })).toThrow(
      /SCORING_WEIGHTS/
    );
  });
  it('rejects queue names that BullMQ cannot safely use', () => {
    expect(loadConfig({ ...requiredEnvironment, QUEUE_NAME: 'test-queue_1' }).QUEUE_NAME).toBe(
      'test-queue_1'
    );
    expect(() => loadConfig({ ...requiredEnvironment, QUEUE_NAME: 'bad:queue' })).toThrow(
      /QUEUE_NAME/
    );
  });
});
