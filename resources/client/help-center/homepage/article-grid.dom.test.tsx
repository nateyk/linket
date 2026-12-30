/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {ArticleGrid} from '@app/help-center/homepage/article-grid';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';

const fixture = vi.hoisted(() => ({
  categories: [
    {
      id: 1,
      name: 'Hidden root heading',
      hide_from_structure: true,
      parent_id: null,
      sections: [
        {
          id: 2,
          parent_id: 1,
          name: 'Basics',
          articles_count: 1,
          articles: [{id: 20, title: 'Welcome', slug: 'welcome'}],
        },
      ],
    },
    {
      id: 3,
      name: 'Billing and Plans',
      parent_id: null,
      articles_count: 1,
      articles: [{id: 30, title: 'Manage subscription', slug: 'subscription-guide'}],
      sections: [
        {
          id: 4,
          parent_id: 3,
          name: 'Invoices',
          articles_count: 1,
          articles: [{id: 40, title: 'Download receipt', slug: 'receipt'}],
        },
      ],
    },
  ],
}));

vi.mock('@app/help-center/help-center-queries', () => ({
  helpCenterQueries: {categories: {landingPageData: () => ({})}},
}));
vi.mock('@tanstack/react-query', () => ({
  useSuspenseQuery: () => ({data: fixture}),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({hcLanding: {content: {variant: 'articleGrid'}}}),
}));

afterEach(cleanup);

describe('Help Center landing category parity', () => {
  it('renders all roots and sections, including a root whose heading is suppressed', () => {
    render(<MemoryRouter><ArticleGrid /></MemoryRouter>);
    expect(screen.queryByText('Hidden root heading')).toBeNull();
    expect(screen.getByRole('link', {name: 'Welcome'}).getAttribute('href'))
      .toBe('/hc/articles/1/2/20/welcome');
    expect(screen.getByRole('link', {name: 'Billing and Plans'})).toBeTruthy();
    expect(screen.getByRole('link', {name: 'Download receipt'}).getAttribute('href'))
      .toBe('/hc/articles/3/4/40/receipt');
  });

  it('links root-attached articles without a bogus null section URL', () => {
    render(<MemoryRouter><ArticleGrid /></MemoryRouter>);
    expect(screen.getByRole('link', {name: 'Manage subscription'}).getAttribute('href'))
      .toBe('/hc/articles/30/subscription-guide');
  });
});
