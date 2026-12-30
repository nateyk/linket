import {expect, test, type Locator, type Page} from '@playwright/test';
import process from 'node:process';
import featurePageLinks from '../../resources/client/landing/feature-page-links.json';

const featurePaths = Object.values(featurePageLinks)
  .flatMap(group => group.map(({slug}) => `/features/${slug}`));

const guidePaths = [
  ...['courses', 'downloads', 'link-in-bio', 'creator-payments'].map(
    slug => `/features/${slug}`,
  ),
  ...['courses', 'downloads'].map(slug => `/am/features/${slug}`),
];

const publicPaths = [
  '/',
  '/contact',
  '/blog',
  '/pricing',
  '/hc',
  ...new Set([...featurePaths, ...guidePaths]),
];

test.use({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
});

function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') {
      const url = message.location().url;
      errors.push(url ? `${message.text()} (${url})` : message.text());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      errors.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });
  return errors;
}

async function expectPublicHeader(page: Page, pathname: string): Promise<void> {
  const response = await page.goto(pathname);

  expect(response?.status(), `${pathname} response`).toBe(200);
  const localized = pathname.startsWith('/am/features/');
  const navLabel = localized ? 'ዋና ምናሌ' : 'Main navigation';
  await expect(page.locator(`[aria-label="${navLabel}"]`)).toHaveCount(1);

  if (await page.evaluate(() => window.innerWidth >= 1024)) {
    await expect(page.getByRole('navigation', {name: navLabel})).toBeVisible();
  } else {
    await expect(page.getByRole('button', {name: localized ? 'ምናሌውን ክፈቱ' : 'Open navigation menu'})).toBeVisible();
  }

  if (pathname.startsWith('/features/') || pathname.startsWith('/am/features/')) {
    await expect(page.locator('#public-header-root > header')).toBeVisible();
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`${pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
    );
  }
}

test('guest desktop pages share the canonical header and keep Blade SEO content', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const errors = collectBrowserErrors(page);

  let canonicalLinks: (string | null)[] | undefined;
  for (const pathname of publicPaths) {
    await expectPublicHeader(page, pathname);
    const localized = pathname.startsWith('/am/features/');
    const nav = page.getByRole('navigation', {name: localized ? 'ዋና ምናሌ' : 'Main navigation'});
    const links = await nav.locator('a').evaluateAll(elements =>
      elements.map(element => element.getAttribute('href')),
    );
    expect(links, `${pathname} legacy portal menu`).not.toContain('/myportal');
    await expect(nav.getByRole('link', {name: 'My Portal', exact: true})).toHaveCount(0);
    await expect(nav.getByRole('link', {name: localized ? 'ዋጋዎች' : 'Pricing', exact: true})).toHaveAttribute('href', '/pricing');
    await expect(nav.getByRole('link', {name: localized ? 'አግኙን' : 'Contact', exact: true})).toHaveAttribute('href', '/contact');
    if (canonicalLinks) {
      expect(links, `${pathname} navigation destinations`).toEqual(canonicalLinks);
    } else {
      canonicalLinks = links;
      expect(links).toContain('/pricing');
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `${pathname} horizontal overflow`,
    ).toBeLessThanOrEqual(1440);
  }

  expect(errors).toEqual([]);
});

test('desktop header menus support keyboard use and full-page navigation across React and Blade routes', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const errors = collectBrowserErrors(page);

  await page.goto('/features/services');
  const header = page.locator('#public-header-root > header');
  await expect(header).toBeVisible();
  expect(await header.evaluate(element => getComputedStyle(element).position)).toBe('sticky');

  const themeToggle = header.getByRole('button', {name: /Switch to (dark|light) mode/});
  const isDarkBeforeToggle = await page.locator('html').evaluate(element =>
    element.classList.contains('dark'),
  );
  await themeToggle.click();
  await expect
    .poll(() => page.locator('html').evaluate(element => element.classList.contains('dark')))
    .toBe(!isDarkBeforeToggle);

  const featureMenu = page.getByRole('button', {name: 'Features'});
  await featureMenu.focus();
  await featureMenu.press('Enter');
  const downloadsMenuItem = page.getByRole('list', {name: 'Sell'})
    .getByRole('link', {name: /Digital Downloads/});
  await expect(downloadsMenuItem).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(downloadsMenuItem).toBeHidden();

  await page.getByRole('link', {name: 'Contact', exact: true}).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.getByRole('navigation', {name: 'Main navigation'})).toBeVisible();

  await page.getByRole('button', {name: 'Resources'}).click();
  await page.getByRole('link', {name: /^Blog\b/}).click();
  await expect(page).toHaveURL(/\/blog$/);

  await page.getByRole('button', {name: 'Features'}).click();
  await page.getByRole('link', {name: 'Online Courses'}).click();
  await expect(page).toHaveURL(/\/features\/courses$/);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect
    .poll(() => header.evaluate(element => Math.round(element.getBoundingClientRect().top)))
    .toBe(0);
  expect(errors).toEqual([]);
});

test.describe('guest mobile header', () => {
  test.use({
    viewport: {width: 390, height: 844},
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  });

  test('all public routes stay in viewport and the mobile menu navigates between React and Blade', async ({page}) => {
    const errors = collectBrowserErrors(page);

    for (const pathname of publicPaths) {
      await expectPublicHeader(page, pathname);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${pathname} horizontal overflow`,
      ).toBeLessThanOrEqual(390);
      const localized = pathname.startsWith('/am/features/');
      const trigger = page.getByRole('button', {name: localized ? 'ምናሌውን ክፈቱ' : 'Open navigation menu'});
      await expect(trigger).toBeVisible();
      await trigger.click();
      const nav = page.getByRole('navigation', {name: localized ? 'የሞባይል ምናሌ' : 'Mobile navigation'});
      await expect(nav.getByRole('link', {name: localized ? 'ዋጋዎች' : 'Pricing'})).toHaveAttribute('href', '/pricing');
      await expect(nav.getByRole('link', {name: localized ? 'አግኙን' : 'Contact', exact: true})).toHaveAttribute('href', '/contact');
      await expect(nav.getByRole('link', {name: 'My Portal', exact: true})).toHaveCount(0);
      await expect(nav.locator('a[href="/myportal"]')).toHaveCount(0);
      await expect(nav.getByRole('list', {name: 'More'})).toHaveCount(0);
      await page.getByRole('button', {name: localized ? 'ምናሌውን ዝጉ' : 'Close menu'}).click();
    }

    await page.goto('/features/downloads');
    await page.getByRole('button', {name: 'Open navigation menu'}).click();
    const mobileNavigation = page.getByRole('navigation', {name: 'Mobile navigation'});
    await expect(mobileNavigation).toBeVisible();
    await mobileNavigation.getByRole('button', {name: 'Resources'}).click();
    await expect(mobileNavigation.getByRole('link', {name: /Contact Us/i})).toHaveCount(0);
    await expect(mobileNavigation.getByRole('link', {name: /Creator Stories/i})).toHaveCount(0);
    await mobileNavigation.getByRole('link', {name: /^Blog\b/}).click();
    await expect(page).toHaveURL(/\/blog$/);

    await page.getByRole('button', {name: 'Open navigation menu'}).click();
    await page.getByRole('navigation', {name: 'Mobile navigation'})
      .getByRole('link', {name: 'Online Courses'}).click();
    await expect(page).toHaveURL(/\/features\/courses$/);
    expect(errors).toEqual([]);
  });
});

test('authenticated header links remain available on Blade pages', async ({page}) => {
  const errors = collectBrowserErrors(page);
  await page.goto('/login');
  await page.getByRole('textbox', {name: 'Email Address'}).fill(
    process.env.LINKET_E2E_CREATOR_EMAIL ?? 'e2e-buyer-creator@example.test',
  );
  await page.getByRole('textbox', {name: 'Password'}).fill(
    process.env.LINKET_E2E_CREATOR_PASSWORD ?? 'E2eBuyerCreator!23',
  );
  await page.getByRole('button', {name: 'Login'}).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);

  await page.goto('/features/downloads');
  await expect(page.locator('#public-header-root > header')).toBeVisible();
  await expect(page.getByRole('link', {name: 'Dashboard'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Sign in'})).toHaveCount(0);
  expect(errors).toEqual([]);
});


// Compare the rendered CSS cascade, not merely equal JSX or link destinations.
async function visualStyle(locator: Locator) {
  await expect(locator).toBeVisible();
  return locator.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      color: style.color,
      background: style.backgroundColor,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
      marginTop: style.marginTop,
      marginBottom: style.marginBottom,
      borderRadius: style.borderRadius,
    };
  });
}

// The html class changes before CSS color transitions have necessarily painted.
// Resolve the active theme's semantic colors on a non-transitioning probe,
// then require the real CTA to settle on both tokens before comparing pages.
async function settledSignupStyle(page: Page, signup: Locator) {
  await expect(signup).toBeVisible();
  const expected = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.cssText =
      'position:absolute;visibility:hidden;pointer-events:none;transition:none;' +
      'color:var(--be-primary-foreground);background-color:var(--be-primary)';
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const colors = {color: style.color, background: style.backgroundColor};
    probe.remove();
    return colors;
  });
  expect(expected.color).not.toBe(expected.background);
  await expect.poll(async () => {
    const style = await visualStyle(signup);
    return {color: style.color, background: style.background};
  }, {message: 'Registration CTA must render the current theme foreground and background'}).toEqual(expected);
  return visualStyle(signup);
}

async function headerVisualStyle(page: Page) {
  const header = page.locator('[data-slot="public-header"]');
  await expect(header).toHaveCount(1);
  const nav = header.getByRole('navigation', {name: 'Main navigation'});
  await expect(nav.getByRole('link', {name: 'My Portal', exact: true})).toHaveCount(0);
  await expect(nav.locator('a[href="/myportal"]')).toHaveCount(0);
  const signup = header.getByRole('link', {name: 'Start free', exact: true});
  const signupStyle = await settledSignupStyle(page, signup);
  return {
    header: await visualStyle(header),
    features: await visualStyle(nav.getByRole('button', {name: 'Features'})),
    pricing: await visualStyle(nav.getByRole('link', {name: 'Pricing', exact: true})),
    contact: await visualStyle(nav.getByRole('link', {name: 'Contact', exact: true})),
    signIn: await visualStyle(header.getByRole('link', {name: 'Sign in', exact: true})),
    signup: signupStyle,
    navItem: await visualStyle(nav.locator('[data-slot="navigation-menu-item"]').first()),
    height: await header.evaluate(element => element.getBoundingClientRect().height),
    contentX: await header.locator(':scope > div').evaluate(element => element.getBoundingClientRect().x),
    contentWidth: await header.locator(':scope > div').evaluate(element => element.getBoundingClientRect().width),
  };
}

async function drawerVisualStyle(page: Page) {
  await page.getByRole('button', {name: 'Open navigation menu'}).click();
  const dialog = page.getByRole('dialog');
  const nav = dialog.getByRole('navigation', {name: 'Mobile navigation'});
  const signup = await settledSignupStyle(page, dialog.getByRole('link', {name: 'Start free', exact: true}));
  await expect(nav.getByRole('link', {name: 'My Portal', exact: true})).toHaveCount(0);
  await expect(nav.locator('a[href="/myportal"]')).toHaveCount(0);
  await expect(nav.getByRole('link', {name: 'Contact', exact: true})).toBeVisible();
  const pricing = await visualStyle(nav.getByRole('link', {name: 'Pricing', exact: true}));
  await nav.getByRole('button', {name: 'Features'}).click();
  const styles = {
    pricing,
    signIn: await visualStyle(dialog.getByRole('link', {name: 'Sign in', exact: true})),
    signup,
    firstMenuItem: await visualStyle(nav.getByRole('list', {name: 'Sell'}).locator('li').first()),
  };
  await dialog.getByRole('button', {name: 'Close menu'}).click();
  await expect(dialog).toBeHidden();
  return styles;
}

for (const scheme of ['light', 'dark'] as const) {
  test(`public header visual parity in ${scheme} mode across React and Blade`, async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.emulateMedia({reducedMotion: 'reduce'});
    await expectPublicHeader(page, '/');
    await expect(page.locator('#root [data-slot="public-header"]')).toBeVisible();
    const toggle = page.locator('[data-slot="public-header"]')
      .getByRole('button', {name: /Switch to (dark|light) mode/});
    await expect(toggle).toBeVisible();
    if (!(await page.locator('html').evaluate((html, value) => html.classList.contains(value), scheme))) {
      await toggle.click();
    }
    const theme = new RegExp(`(?:^|\\s)${scheme}(?:\\s|$)`);
    await expect(page.locator('html')).toHaveClass(theme);
    await page.mouse.move(0, 300);
    // Prove the live theme switch has finished before taking the baseline.
    const desktop = await headerVisualStyle(page);
    await page.setViewportSize({width: 390, height: 844});
    const mobile = await drawerVisualStyle(page);

    for (const pathname of ['/features/services', '/features/downloads', '/features/about-linket']) {
      await page.setViewportSize({width: 1440, height: 900});
      await expectPublicHeader(page, pathname);
      await expect(page.locator('html')).toHaveClass(theme);
      await page.mouse.move(0, 300);
      expect(await headerVisualStyle(page), `${pathname} desktop styles`).toEqual(desktop);

      await page.setViewportSize({width: 390, height: 844});
      expect(await drawerVisualStyle(page), `${pathname} mobile styles`).toEqual(mobile);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });
}


test('creator homepage visual parity: stages stay compact and reflow on desktop and mobile', async ({page}) => {
  await page.setViewportSize({width: 1920, height: 1080});
  await page.goto('/');
  const journey = page.locator('.creator-showcase-journey');
  const tabs = journey.getByRole('tablist');
  const stage = journey.locator('.creator-showcase-tab-root');
  const storefront = page.locator('.creator-showcase-storefront-frame').first();
  await expect(journey).toBeVisible();
  await expect(storefront).toBeVisible();

  for (const {width, height} of [
    {width: 1920, height: 1080},
    {width: 1280, height: 720},
    {width: 390, height: 844},
  ]) {
    await page.setViewportSize({width, height});
    await expect(stage).toHaveAttribute('data-orientation', width >= 900 ? 'vertical' : 'horizontal');
    expect((await stage.boundingBox())!.width).toBeLessThanOrEqual(Math.min(780, width));
    expect((await storefront.boundingBox())!.width).toBeLessThanOrEqual(Math.min(720, width));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const artwork = storefront.locator('[data-artwork-layout="single"] > div > img');
    if (width >= 900 && await artwork.count()) {
      await artwork.scrollIntoViewIfNeeded();
      await expect.poll(async () => (await artwork.boundingBox())!.height)
        .toBeLessThanOrEqual(Math.min(440, Math.max(300, height * .55)) + 1);
    }
    const next = tabs.getByRole('tab').nth(1);
    await next.click();
    await expect(next).toHaveAttribute('aria-selected', 'true');
    const visiblePanel = journey.locator('[role="tabpanel"]:visible');
    await expect(visiblePanel).toHaveCount(1);
    await expect(visiblePanel).toHaveAttribute('aria-labelledby', (await next.getAttribute('id'))!);
    const first = tabs.getByRole('tab').first();
    await first.click();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(visiblePanel).toHaveCount(1);
    await expect(visiblePanel).toHaveAttribute('aria-labelledby', (await first.getAttribute('id'))!);
  }
});


test('creator homepage visual parity: hero corners follow the theme card radius', async ({page}) => {
  await page.goto('/');
  const frame = page.locator('#root .creator-showcase-hero-frame');
  await expect(frame.locator('figure').first()).toBeVisible();

  for (const width of [390, 1440]) {
    await page.setViewportSize({width, height: 900});
    await expect(frame).toBeVisible();
    // Read the actual mounted hero after React has reflowed. Keep CSS values
    // as strings until the browser has provided nonempty computed properties.
    await expect.poll(() => page.evaluate(() => {
      const figure = document.querySelector('#root .creator-showcase-hero-frame figure');
      return figure && getComputedStyle(figure).getPropertyValue('border-top-left-radius');
    })).toMatch(/^\d+(?:\.\d+)?px$/);

    for (const theme of ['radius-none', 'radius-sm', 'radius-md', 'radius-lg']) {
      // Use a fixture outside React's managed tree to exercise the real CSS
      // across theme settings without racing a responsive React re-render.
      const radii = await page.evaluate(themeClass => {
        const fixture = document.createElement('div');
        fixture.className = `creator-showcase-hero-frame ${themeClass}`;
        fixture.style.cssText = 'position:fixed;inset:0 auto auto 0;width:300px;visibility:hidden;pointer-events:none';
        fixture.innerHTML = '<figure class="creator-hero-mat"><img alt="" width="100" height="70"></figure><div class="rounded-card"></div>';
        document.body.append(fixture);
        try {
          const figure = fixture.querySelector('figure')!;
          const image = figure.querySelector('img')!;
          const reference = fixture.querySelector('.rounded-card')!;
          const outer = getComputedStyle(figure);
          return {
            outer: outer.getPropertyValue('border-top-left-radius'),
            reference: getComputedStyle(reference).getPropertyValue('border-top-left-radius'),
            padding: outer.getPropertyValue('padding-left'),
            border: outer.getPropertyValue('border-left-width'),
            inner: getComputedStyle(image).getPropertyValue('border-top-left-radius'),
          };
        } finally {
          fixture.remove();
        }
      }, theme);
      const label = `${theme} at ${width}px`;
      for (const [property, value] of Object.entries(radii)) {
        expect(value, `${label} ${property}`).toMatch(/^\d+(?:\.\d+)?px$/);
      }
      expect(radii.outer, label).toBe(radii.reference);
      expect(parseFloat(radii.inner)).toBeCloseTo(Math.max(0, parseFloat(radii.outer) - parseFloat(radii.padding) - parseFloat(radii.border)), 1);
      if (theme === 'radius-none') expect(radii.outer).toBe('0px');
    }
  }
});


test('contact visual parity keeps the heading visible during a delayed lazy form', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  await page.route(/contact-us-page(?:-[^/]+\.js|\.tsx)(?:\?.*)?$/, async route => {
    await gate;
    await route.continue();
  });
  const heading = page.getByRole('heading', {name: 'Contact us', level: 1});
  try {
    await page.goto('/contact', {waitUntil: 'commit'});
    await expect(page.locator('[data-contact-loading]')).toBeVisible({timeout: 30000});
    await expect(heading).toBeInViewport();
    await expect(page.getByRole('textbox', {name: 'Message'})).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator('[data-contact-loading]')).toHaveCount(0);
  await expect(heading).toBeInViewport();
  await expect(page.getByRole('textbox', {name: 'Message'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Send message'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Amharic guide visual parity keeps localized navigation and authentication destinations', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await expectPublicHeader(page, '/am/features/courses');
  const header = page.locator('[data-slot="public-header"]');
  await expect(header.getByRole('navigation', {name: 'ዋና ምናሌ'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'ባህሪያት'})).toBeVisible();
  await expect(header.getByRole('link', {name: 'በነፃ ይጀምሩ'})).toHaveAttribute('href', '/register?lang=am');
  await expect(header.getByRole('link', {name: 'ይግቡ'})).toHaveAttribute('href', '/login?lang=am');
  await expect(page.locator('main [data-creator-cta="feature"]')).toHaveAttribute('href', /register\?lang=am$/);
  await page.setViewportSize({width: 390, height: 844});
  await header.getByRole('button', {name: 'ምናሌውን ክፈቱ'}).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('navigation', {name: 'የሞባይል ምናሌ'})).toBeVisible();
  await expect(drawer.getByRole('link', {name: 'በነፃ ይጀምሩ'})).toHaveAttribute('href', '/register?lang=am');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
