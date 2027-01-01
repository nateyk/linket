import {expect, test} from 'vitest';
import {apiErrorStatusIs, getApiErrorMessage, parseApiError} from './parsed-api-error';

test.each([undefined, null, '', '<html>Temporary upstream error</html>'])(
  'retains the HTTP status and safe fallback for a non-JSON response (%j)',
  data => {
    const error = {isAxiosError: true, response: {status: 503, data}};
    expect(apiErrorStatusIs(error, 503)).toBe(true);
    expect(getApiErrorMessage(error)).toBe('An error occurred.');
    expect(parseApiError(error)).toMatchObject({
      status: 503, message: 'An error occurred.', errors: {}, type: 'error',
    });
  },
);

test('preserves structured API field errors', () => {
  const error = {
    isAxiosError: true,
    response: {status: 422, data: {message: 'Invalid', errors: {title: ['Enter title']}}},
  };
  expect(apiErrorStatusIs(error, 422)).toBe(true);
  expect(getApiErrorMessage(error, 'title')).toBe('Enter title');
});
