import { commonOptions } from './workload.js';
export { default, setup } from './workload.js';
export const options = {
  ...commonOptions,
  stages: [
    { duration: '1m', target: 25 },
    { duration: '30m', target: 25 },
    { duration: '1m', target: 0 }
  ]
};
