/** @vitest-environment jsdom */
import {fireEvent, render, screen} from '@testing-library/react';
import {expect, test, vi} from 'vitest';
import {ItemReviewQueue, reviewQueueKey, reviewQueueState} from './admin-item-review-queue';
import {FilterOperator} from '@common/datatable/filters/backend-filter';
import {ProductStatusBadge, ProductTypeLabel} from './admin-digital-product-display';

test('review queue uses actual server totals and exposes every moderation scope', () => {
  const select = vi.fn();
  render(<ItemReviewQueue counters={{
    total: {total: 12}, updated: {total: 2}, published: {total: 3},
    draft: {total: 4}, archived: {total: 1}, approved: {total: 5},
  }} active="updated" onSelect={select} />);
  expect(screen.getByRole('button', {name: 'Updates pending 2'}).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button', {name: 'Approved (no updates) 3'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Approved (all) 5'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Draft 4'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Archived 1'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Pending review —'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Archived 1'}));
  expect(select).toHaveBeenCalledWith('archived');
  expect(reviewQueueKey('updated', 'draft')).toBe('updated');
  expect(reviewQueueKey('', 'archived')).toBe('archived');
  expect(reviewQueueKey('', '')).toBe('all');
  expect(reviewQueueState('updated')).toEqual({status: null, scope: 'updated'});
  expect(reviewQueueState('draft')).toEqual({
    status: {value: 'draft', operator: FilterOperator.eq}, scope: null,
  });
  expect(reviewQueueState('all')).toEqual({status: null, scope: null});
});

test('archived is never mislabeled as pending and item type metadata is explicit', () => {
  const view = render(<><ProductStatusBadge status="archived" /><ProductTypeLabel type="course" /></>);
  expect(screen.getByText('Archived')).toBeTruthy();
  expect(screen.queryByText('Pending')).toBeNull();
  expect(screen.getByText('Course')).toBeTruthy();
  view.rerender(<><ProductStatusBadge status="approved" hasPendingUpdate /><ProductTypeLabel type="ebook" /></>);
  expect(screen.getByText('Updates pending')).toBeTruthy();
  expect(screen.getByText('Ebook')).toBeTruthy();
  view.rerender(<ProductTypeLabel type="audio" />);
  expect(screen.getByText('Audio')).toBeTruthy();
  view.rerender(<ProductTypeLabel type="digital" />);
  expect(screen.getByText('Digital download')).toBeTruthy();
});
