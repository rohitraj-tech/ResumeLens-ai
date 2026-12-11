import { commonOptions } from './workload.js';
export { burst as default, setup } from './workload.js';
export const options = {
  ...commonOptions,
  scenarios: {
    burst: { executor: 'per-vu-iterations', vus: 100, iterations: 1, maxDuration: '1m' }
  }
};
