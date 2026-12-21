import {expect, test} from 'vitest';
import {isGenericSocialHomepage} from './social-link';

test('only generic social homepages are excluded', () => {
  for (const url of [
    'https://facebook.com',
    'https://www.instagram.com/?lang=en',
    'https://x.com/',
  ]) {
    expect(isGenericSocialHomepage(url)).toBe(true);
  }
  for (const url of [
    'https://x.com/linket',
    '/contact',
    'https://example.com/',
    'https://facebook.com.example.org/',
  ]) {
    expect(isGenericSocialHomepage(url)).toBe(false);
  }
});
