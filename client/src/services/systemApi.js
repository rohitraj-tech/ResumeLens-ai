import { getJson } from './http';

export function getReadiness() {
  return getJson('/readiness');
}
