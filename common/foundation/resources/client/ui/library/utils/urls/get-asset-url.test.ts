import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {describe, expect, it, vi} from 'vitest';
import {getAssetUrl, getPublicImageUrl} from './get-asset-url';

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: vi.fn(() => ({
    settings: {
      base_url: 'https://link.et',
      asset_url: 'https://static.link.et',
      public_images_url: 'https://media.link.et/',
    },
  })),
}));

describe('public image URL routing', () => {
  it('preserves local upload paths without initialized settings', () => {
    vi.mocked(getBootstrapData).mockReturnValueOnce(null!);
    vi.mocked(getBootstrapData).mockReturnValueOnce(null!);
    expect(getAssetUrl('/storage/images/avatar.jpg')).toBe(
      '/storage/images/avatar.jpg',
    );
  });

  it('maps bundled images and icons while preserving query and fragment', () => {
    expect(getPublicImageUrl('/images/avatars/male-1.jpg?v=2#preview')).toBe(
      'https://media.link.et/images/avatars/male-1.jpg?v=2#preview',
    );
    expect(getAssetUrl('https://link.et/favicon.svg')).toBe(
      'https://media.link.et/favicon.svg',
    );
  });

  it('leaves external images, stored uploads, and build assets on their existing paths', () => {
    expect(getPublicImageUrl('//example.com/images/logo.png')).toBeUndefined();
    expect(getAssetUrl('//example.com/images/logo.png')).toBe(
      '//example.com/images/logo.png',
    );
    expect(getPublicImageUrl('/storage/images/avatar.jpg')).toBeUndefined();
    expect(getAssetUrl('assets/logo.svg')).toBe(
      'https://static.link.et/build/assets/logo.svg',
    );
  });
});
