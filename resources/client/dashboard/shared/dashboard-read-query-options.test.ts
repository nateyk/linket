import {AxiosError, CanceledError, type AxiosResponse} from 'axios';
import {describe, expect, it} from 'vitest';
import {dashboardReadQueryOptions} from './dashboard-read-query-options';

const retry = dashboardReadQueryOptions.retry;
const httpError = (status: number) =>
  new AxiosError('Synthetic response', 'ERR_BAD_RESPONSE', undefined, undefined, {status} as AxiosResponse);

describe('dashboard transient read retries', () => {
  it('retries a network failure or transient server error only once', () => {
    for (const error of [new AxiosError('Network'), httpError(408), httpError(503)]) {
      expect(retry(0, error)).toBe(true);
      expect(retry(1, error)).toBe(false);
    }
  });
  it('does not replay canceled or permanent failed reads', () => {
    for (const error of [new CanceledError(), new Error('bug'), httpError(401), httpError(403), httpError(404), httpError(422), httpError(429)]) {
      expect(retry(0, error)).toBe(false);
    }
  });
});
