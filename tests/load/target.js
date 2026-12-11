import { commonOptions } from './workload.js';
export { default, setup } from './workload.js';
export const options = {
  ...commonOptions,
  stages: [
    { duration: '2m', target: 100 },
    { duration: '10m', target: 100 },
    { duration: '1m', target: 0 }
  ]
};
