/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {emptyServiceForm} from '../services/service-form-state';
import {productPreviewData, servicePreviewData, StorefrontProductPreview} from './storefront-preview';

const {get} = vi.hoisted(() => ({get: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {site_name: 'Linket'}, biolink: {}}),
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));
afterEach(() => get.mockReset());

test('private product mapper only carries public content and metadata; never file destinations', () => {
  const data = productPreviewData({title: 'Draft', description: '<p>Description</p>', type: 'audio', priceCents: 100, currency: 'ETB', coverUrl: '/cover.png', fileCount: 2, samples: [{kind: 'audio', title: 'Preview track'}]});
  expect(data.files_count).toBe(2);
  expect(data.cover).toEqual({url: '/cover.png'});
  expect(data.samples).toBeUndefined();
  expect(data.payment_mode).toBe('chapa');
});

test('unsaved service markup preserves formatting but strips links, remote media and scripts', () => {
  const data = servicePreviewData({...emptyServiceForm(), title: 'Draft', description: '<p>Safe <strong onclick="bad()">bold</strong><a href="https://private.test"> link</a><img src="https://private.test/image"><script>bad()</script></p>'});
  expect(data.description).toBe('<p>Safe <strong>bold</strong> link</p>');
  expect(data.description).not.toContain('private.test');
  expect(data.description).not.toContain('bad()');
});

test('uses the selected authorized storefront appearance and sample preview without any media requests', async () => {
  get.mockResolvedValueOnce({data: {data: {id: 2, name: 'Studio', profile_config: {display_name: 'Theme Studio'}, appearance: {config: {btnConfig: {variant: 'glass', radius: 'rounded-none', shadow: 'hard'}}}}}});
  const user = userEvent.setup();
  render(<MemoryRouter><StorefrontProductPreview store={{id: 2, name: 'Studio'}} draft={{title: 'Draft audio', description: 'Audio content', type: 'audio', priceCents: 100, currency: 'ETB', samples: [{kind: 'audio', title: 'Preview track'}]}} /></MemoryRouter>);
  expect(await screen.findByText('By Theme Studio', {}, {timeout: 10000})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Buy now'})).toHaveProperty('disabled', true);
  await user.click(screen.getByRole('tab', {name: 'Samples'}));
  expect(screen.getByText('Preview track')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
  expect(get.mock.calls.map(call => call[0])).toEqual(['/api/v1/stores/2']);
});
