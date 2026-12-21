import {expect, test, type Page} from '@playwright/test';

test.use({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});

const article = {
  id: 1,
  title: 'የሽያጭ መመሪያ',
  slug: 'sales-guide',
  excerpt: 'A guide for creators.',
  body: '<p>Public guide content.</p>',
  cover_image: null,
  published_at: '2026-01-01T00:00:00Z',
  reading_time_minutes: 1,
  views: 0,
  blog_category_id: 1,
  category: {id: 1, name: 'Guides', slug: 'guides'},
  author: null,
};
const category = {id: 1, name: 'Guides', slug: 'guides', views: 0};
const pagination = {current_page: 1, last_page: 1, per_page: 20, total: 1};

function head(
  title: string,
  path: string,
  schema = false,
  noindex = false,
): string {
  const canonical = 'https://link.et' + path;
  return `<title>${title}</title><meta name="description" content="Description for ${title}">
    <link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}">
    ${noindex ? '<meta name="robots" content="noindex, follow">' : ''}
    ${schema ? '<script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting"}</script>' : ''}`;
}

async function mockBlog(page: Page): Promise<void> {
  await page.route('**/api/v1/blog**', async route => {
    const url = new URL(route.request().url());
    let json: object;
    if (url.pathname.endsWith('/categories/guides')) {
      json = {
        category,
        articles: [article],
        pagination,
        seoTags: head('Guides', '/blog/categories/guides'),
      };
    } else if (url.pathname.endsWith('/sales-guide')) {
      json = {
        article,
        relatedArticles: [],
        seoTags: head(article.title, '/blog/sales-guide', true),
      };
    } else if (url.pathname.endsWith('/blog')) {
      const search = url.searchParams.has('search');
      json = {
        data: [article],
        pagination,
        seoTags: head(
          'Blog',
          search ? '/blog?search=guide' : '/blog',
          false,
          search,
        ),
      };
    } else {
      await route.continue();
      return;
    }
    await route.fulfill({json});
  });
}

for (const width of [390, 1440]) {
  test(`blog head follows client navigation at ${width}px`, async ({
    page,
    baseURL,
  }) => {
    expect([
      'localhost',
      '127.0.0.1',
      'linket.ddev.site',
      'qa-linket.example.test',
    ]).toContain(new URL(baseURL!).hostname);
    await page.setViewportSize({width, height: 900});
    await mockBlog(page);
    await page.goto('/blog');
    await expect(page.locator('head title')).toHaveCount(1);
    await expect(page).toHaveTitle(/Blog/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/blog$/,
    );
    await page
      .getByRole('link', {name: /የሽያጭ መመሪያ/})
      .first()
      .click();
    await expect(page).toHaveTitle(article.title);
    await expect(
      page.locator('head script[type="application/ld+json"]'),
    ).toHaveCount(1);
    await page
      .locator('article nav')
      .getByRole('link', {name: 'Guides'})
      .click();
    await expect(page).toHaveTitle('Guides');
    await expect(
      page.locator('head script[type="application/ld+json"]'),
    ).toHaveCount(0);
    await page.getByRole('link', {name: 'Blog', exact: true}).first().click();
    await expect(page).toHaveTitle(/Blog/);
    await page.goto('/blog?search=guide');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      /noindex/,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}
