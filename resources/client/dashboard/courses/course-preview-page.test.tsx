/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {Component} from './course-preview-page';
import fs from 'node:fs';
import path from 'node:path';

const {get} = vi.hoisted(() => ({get: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {site_name: 'Linket'}, biolink: {}}),
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));

afterEach(() => get.mockReset());

function renderRoute() {
  render(<MemoryRouter initialEntries={['/dashboard/items/5/course/preview']}>
    <Routes><Route path="/dashboard/items/:productId/course/preview" element={<Component />} /></Routes>
  </MemoryRouter>);
}

test('course preview is standalone, authenticated, and uses the private minimal preview surface', async () => {
  const routes = fs.readFileSync(path.resolve('resources/client/dashboard/dashboard-routes.tsx'), 'utf8');
  expect(routes).toContain("path: 'dashboard/items/:productId/course/preview'");
  expect(routes).not.toContain("path: 'items/:productId/course/preview'");
  get.mockResolvedValueOnce({data: {data: {id: 5, course: {id: 7}}}})
    .mockResolvedValueOnce({data: {data: {product: {
      id: 5, title: 'Course landing', price_cents: 10000, currency: 'ETB', description: '<p>Long URL https://example.test/' + 'a'.repeat(220) + '</p>',
    }, chapters: [{id: 1, title: 'Chapter', lessons: [{id: 2, title: 'Lesson'}]}]}}});
  renderRoute();
  expect(await screen.findByRole('heading', {name: 'Course landing'}, {timeout: 10000})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Buy now'})).toHaveProperty('disabled', true);
  expect(screen.getByRole('link', {name: 'Back to builder'})).toHaveProperty('href', expect.stringContaining('/dashboard/items/5/course'));
  expect(get.mock.calls.map(call => call[0])).toEqual(['/api/v1/items/5', '/api/v1/courses/7/preview?surface=storefront']);
  expect(screen.queryByText('Dashboard')).toBeNull();
});

test('authorization failure does not display course content', async () => {
  get.mockRejectedValueOnce(new Error('Forbidden'));
  renderRoute();
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Unable to load your course preview.');
  expect(screen.queryByRole('button', {name: 'Buy now'})).toBeNull();
  expect(get).toHaveBeenCalledTimes(1);
});
