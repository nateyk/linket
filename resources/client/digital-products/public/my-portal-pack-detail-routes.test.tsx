import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

describe('my portal download and audio detail', () => {
  test('mounts pack detail routes and Open links under myportal', () => {
    const router = fs.readFileSync(
      path.resolve('resources/client/app-router.tsx'),
      'utf8',
    );
    const packs = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-entitlement-packs.tsx',
      ),
      'utf8',
    );
    const downloadPage = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-download-detail-page.tsx',
      ),
      'utf8',
    );
    const audioPage = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-audio-player-page.tsx',
      ),
      'utf8',
    );
    const downloadFiles = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-download-files-card.tsx',
      ),
      'utf8',
    );
    const downloadAccess = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-download-access-card.tsx',
      ),
      'utf8',
    );

    expect(router).toContain("path: 'myportal/downloads/:orderId'");
    expect(router).toContain("path: 'myportal/audio/:orderId'");
    expect(router).toContain('portal-download-detail-page');
    expect(router).toContain('portal-audio-player-page');

    expect(packs).toContain('/myportal/downloads/');
    expect(packs).toContain('/myportal/audio/');
    expect(packs).toContain('<Trans message="Open" />');

    const actions = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/portal-pack-actions.ts',
      ),
      'utf8',
    );

    expect(downloadPage).toContain('/myportal?section=downloads');
    expect(downloadPage).toContain('lg:grid-cols-[minmax(0,1fr)_320px]');
    expect(downloadPage).not.toContain('aspect-video');
    expect(downloadFiles).toContain('Your files');
    expect(downloadFiles).toContain('Download all');
    expect(downloadAccess).toContain('Resend receipt');
    expect(actions).toContain(
      '${purchaseActionBase(isAccountPurchaseSurface())}/${order.id}/downloads/',
    );
    expect(downloadPage).not.toContain('@app/account-settings');
    expect(downloadPage).not.toContain('License key');
    expect(downloadPage).not.toContain('Version history');

    expect(audioPage).toContain('/myportal?section=audio');
    expect(audioPage).toContain('lg:grid-cols-[minmax(0,1fr)_340px]');
    expect(audioPage).toContain('<audio');
    expect(audioPage).toContain('Previous track');
    expect(audioPage).toContain('Next track');
    expect(audioPage).toContain('Resend receipt');
    expect(audioPage).not.toContain('@app/account-settings');
    expect(audioPage).not.toContain('BPM');
    expect(audioPage).not.toContain("'WAV'");
  });
});
