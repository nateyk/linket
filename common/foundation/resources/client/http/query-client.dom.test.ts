/** @vitest-environment jsdom */
import axios, {AxiosError, type AxiosResponse, type InternalAxiosRequestConfig} from 'axios';
import {afterEach, expect, it, vi} from 'vitest';
import {apiClient} from './query-client';

vi.mock('@common/admin/settings/preview/use-settings-preview-mode', () => ({
  getSettingsPreviewMode: () => ({isInsideSettingsPreview: false}),
}));
vi.mock('@common/http/get-echo-socket-id', () => ({getEchoSocketId: () => null}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({mergeBootstrapData: vi.fn()}));

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

it('joins concurrent 419s to one refresh and retries each original request once', async () => {
  let resolveRefresh: (value: any) => void = () => {};
  const get = vi.spyOn(axios, 'get').mockImplementation(
    () => new Promise(resolve => { resolveRefresh = resolve; }),
  );
  const requests: string[] = [];
  let initialCalls = 0;
  let bothFailed: () => void = () => {};
  const initialFailures = new Promise<void>(resolve => { bothFailed = resolve; });
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    requests.push(config.url!);
    const retry = (config as InternalAxiosRequestConfig & {_csrfRetry?: boolean})._csrfRetry;
    if (!retry) {
      initialCalls++;
      if (initialCalls === 2) bothFailed();
      const response = {status: 419, data: {}, config, headers: {}, statusText: 'Expired'} as AxiosResponse;
      throw new AxiosError('Expired', 'ERR_BAD_REQUEST', config, undefined, response);
    }
    return {status: 200, data: {ok: true}, config, headers: {}, statusText: 'OK'};
  };
  const first = apiClient.get('stores');
  const second = apiClient.get('workspaces');
  await initialFailures;
  await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  resolveRefresh({data: {csrf_token: 'fresh-test-token'}});
  const responses = await Promise.all([first, second]);
  expect(responses.map(r => r.status)).toEqual([200, 200]);
  expect(get).toHaveBeenCalledTimes(1);
  expect(requests.filter(x => x === 'api/v1/stores')).toHaveLength(2);
  expect(requests.filter(x => x === 'api/v1/workspaces')).toHaveLength(2);
});
