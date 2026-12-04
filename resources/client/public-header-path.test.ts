import {describe, expect, test} from 'vitest';
import {getPublicHeaderPath} from './public-header-path';

describe('public header route path', () => {
  test('preserves paths when the app is hosted at the domain root', () => {
    expect(getPublicHeaderPath('/features/courses', '/')).toBe(
      '/features/courses',
    );
  });

  test('removes the app base URI from paths hosted below the domain root', () => {
    expect(getPublicHeaderPath('/linket/features/courses', '/linket/')).toBe(
      '/features/courses',
    );
  });

  test('maps the app base path itself to its router root', () => {
    expect(getPublicHeaderPath('/linket', '/linket/')).toBe('/');
  });

  test('falls back to the router root for an empty pathname', () => {
    expect(getPublicHeaderPath('', '/')).toBe('/');
    expect(getPublicHeaderPath('', '/linket/')).toBe('/');
  });

  test('preserves the trailing slash at the app base path', () => {
    expect(getPublicHeaderPath('/linket/', '/linket/')).toBe('/');
  });

  test('does not strip a partial base URI match', () => {
    expect(getPublicHeaderPath('/linketer/features/courses', '/linket/')).toBe(
      '/linketer/features/courses',
    );
  });
});
