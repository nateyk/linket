/** @vitest-environment jsdom */
import {cleanup, render, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Helmet} from './helmet';

vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({trans: (value: {message: string}) => value.message}),
}));

afterEach(() => {
  cleanup();
  document.head.innerHTML = '';
});

function keepStagingRobots() {
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex, nofollow';
  robots.dataset.keep = 'true';
  document.head.appendChild(robots);
}

describe('Helmet robots ownership', () => {
  it('removes language alternates when navigating to an unpaired page', async () => {
    const {rerender} = render(
      <Helmet tags={'<title>Guide</title><link rel="alternate" hreflang="am" href="https://link.et/blog/guide-am">'} />,
    );
    await waitFor(() => expect(document.title).toBe('Guide'));
    expect(document.head.querySelectorAll('link[hreflang]')).toHaveLength(1);

    rerender(<Helmet tags="<title>Blog</title>" />);
    await waitFor(() => expect(document.title).toBe('Blog'));
    expect(document.head.querySelectorAll('link[hreflang]')).toHaveLength(0);
  });

  it('keeps the staging directive when replacing HTML metadata', async () => {
    keepStagingRobots();
    const {rerender} = render(
      <Helmet
        tags={
          '<title>Search</title><meta name="robots" content="noindex, follow">'
        }
      />,
    );
    await waitFor(() => expect(document.title).toBe('Search'));
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(
      1,
    );
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
        ?.content,
    ).toBe('noindex, nofollow');
    rerender(
      <Helmet
        tags={
          '<title>Blog</title><link rel="canonical" href="https://link.et/blog">'
        }
      />,
    );
    await waitFor(() => expect(document.title).toBe('Blog'));
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(
      1,
    );
  });

  it('keeps the staging directive when replacing element metadata', async () => {
    keepStagingRobots();
    render(
      <Helmet>
        <meta name="robots" content="index, follow" />
        <meta name="description" content="Blog description" />
      </Helmet>,
    );
    await waitFor(() =>
      expect(
        document.head.querySelector('meta[name="description"]'),
      ).not.toBeNull(),
    );
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(
      1,
    );
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
        ?.content,
    ).toBe('noindex, nofollow');
  });

  it('replaces a page-specific search directive on navigation', async () => {
    const {rerender} = render(
      <Helmet
        tags={
          '<title>Search</title><meta name="robots" content="noindex, follow">'
        }
      />,
    );
    await waitFor(() => expect(document.title).toBe('Search'));
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
        ?.content,
    ).toBe('noindex, follow');
    rerender(
      <Helmet
        tags={'<title>Blog</title><meta name="description" content="Blog">'}
      />,
    );
    await waitFor(() => expect(document.title).toBe('Blog'));
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
});
