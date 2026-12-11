import { commonOptions } from './workload.js';
export { default, setup } from './workload.js';
export const options = {
  ...commonOptions,
  stages: [
    { duration: '1m', target: 25 },
    { duration: '15s', target: 150 },
    { duration: '1m', target: 150 },
    { duration: '30s', target: 0 }
  ]
};
