import { commonOptions } from './workload.js';
export { default, setup } from './workload.js';
export const options = { ...commonOptions, vus: 5, duration: '30s' };
