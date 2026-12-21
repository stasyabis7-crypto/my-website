const { test, expect } = require('@playwright/test');

const pages = ['/', '/about/', '/projects/articles/', '/projects/playground/',
  '/projects/ozon-crm/customer-segments/', '/projects/avito-charity/subscription/', '/projects/avito-charity/recycle-map/'];

test.beforeEach(async ({ context }) => {
  // Third-party analytics availability must not decide whether the site is healthy.
  await context.route(/https:\/\/(?:mc\.yandex\.(?:ru|com)|www\.googletagmanager\.com|www\.google-analytics\.com)\//,
    route => route.fulfill({ status: 204, body: '' }));
});

for (const path of pages) test(`page loads, scrolls and has no broken resources: ${path}`, async ({ page, baseURL }) => {
  const failures = [];
  const origin = new URL(baseURL).origin;
  page.on('pageerror', error => failures.push(error.message));
  page.on('response', response => {
    if (new URL(response.url()).origin === origin && response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', request => {
    if (new URL(request.url()).origin === origin && !request.failure()?.errorText.includes('ERR_ABORTED')) {
      failures.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  expect(response.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/is-page-loading/);
  await expect(page.locator('.page-spinner')).not.toHaveClass(/is-visible/);
  // Incremental scrolling exercises lazy media and the shared section overlap.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    scrollTo({ top: 0, behavior: 'instant' });
  });
  // Scrolling a carousel into view can replace its preview with an animation.
  // Keep the original nodes so the remaining visible images aren't renumbered.
  for (const image of await page.locator('img:visible').elementHandles()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth > 0),
      { message: `Image must load: ${await image.getAttribute('src')}` }).toBe(true);
  }
  const wideFrames = page.locator('.case--grid .cg > :is(.cg-photo, .cg-bleed):not(.cg-q234)');
  if (await wideFrames.count()) {
    const outsideGrid = await wideFrames.evaluateAll(frames => frames.filter(frame => {
      const grid = frame.parentElement.getBoundingClientRect();
      const rect = frame.getBoundingClientRect();
      const media = frame.querySelector('.case-slideshow__slides') || frame;
      return Math.abs(rect.left - grid.left) > 1 || Math.abs(rect.right - grid.right) > 1 ||
        parseFloat(getComputedStyle(media).borderTopLeftRadius) <= 0;
    }).map(frame => frame.className));
    expect(outsideGrid, 'Wide case media should have rounded corners and match the grid').toEqual([]);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, 'No horizontal scroll on phones or desktop').toBeLessThanOrEqual(1);
  const dirtyLinks = await page.locator('a[href]').evaluateAll(links => links.filter(link => {
    const target = new URL(link.href);
    return target.origin === location.origin && /\/$|\.html$/.test(target.pathname) && /\.html$|\?/.test(target.pathname + target.search);
  }).map(link => link.href));
  expect(dirtyLinks).toEqual([]);
  expect(failures).toEqual([]);
});

test('hero corners follow the feed inset and reset at the top or with reduced motion', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('.mood-hero--video .mood-stage');
  const cover = page.locator('.feed-card__cover').first();
  const radius = await cover.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius));
  expect(radius).toBeGreaterThan(0);
  const scroll = fraction => stage.evaluate((el, value) => {
    scrollTo({ top: el.offsetHeight * value, behavior: 'instant' });
  }, fraction);
  await expect(stage).toHaveCSS('border-radius', '0px');
  await scroll(.225);
  await expect.poll(() => stage.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius)))
    .toBeCloseTo(radius / 2, 1);
  await scroll(.5);
  await expect(stage).toHaveCSS('border-radius', radius + 'px');
  await scroll(0);
  await expect(stage).toHaveCSS('border-radius', '0px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await scroll(.5);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(stage).toHaveCSS('border-radius', '0px');
});

test('manual language survives clean navigation, reload and old shared links', async ({ page }) => {
  await page.goto('/?lang=ru#works-gallery', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveURL(/\/#works-gallery$/);
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.getByRole('button', { name: 'Переключить на английский' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveURL(/\/about\/$/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const resume = page.locator('a[data-resume-document]').first();
  expect(await resume.getAttribute('href')).toMatch(/\/cv-en(?:\.[a-f0-9]+)?\.pdf/);
});

test('CRM banner captions switch languages without losing the section link', async ({ page }) => {
  await page.goto('/projects/ozon-crm/customer-segments/?lang=en#recommendation-steps', { waitUntil: 'domcontentloaded' });
  const headings = page.locator('#recommendation-steps .cg-banner-row h3');
  await expect(headings).toHaveText(['Who to send to', 'What to offer', 'How to show it']);
  await page.getByRole('button', { name: 'Switch to Russian' }).click();
  await expect(headings).toHaveText(['Кому отправить', 'Что предложить', 'Как показывать']);
  await expect(page).toHaveURL(/\/customer-segments\/#recommendation-steps$/);
  await expect(page.locator('#recommendation-steps .cg-banner-row')).toBeInViewport();
  await page.getByRole('button', { name: 'Переключить на английский' }).click();
  await expect(headings).toHaveText(['Who to send to', 'What to offer', 'How to show it']);
  await expect(page).toHaveURL(/\/customer-segments\/#recommendation-steps$/);
  await expect(page.locator('#recommendation-steps .cg-banner-row')).toBeInViewport();
});

test('country chooses first language; manual choice wins when localStorage is blocked', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'portfolio-country', value: 'KZ', url: baseURL }]);
  // Override the fixture country on this response, simulating a visitor from KZ.
  await page.route('**/', async route => {
    const response = await route.fetch();
    const headers = response.headers();
    headers['set-cookie'] = 'portfolio-country=KZ; Path=/; SameSite=Lax';
    await route.fulfill({ response, headers });
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Disabled', 'SecurityError'); } });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.getByRole('button', { name: 'Переключить на английский' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveURL(baseURL + '/');
});

test('legacy page URLs redirect while query language and fragments remain usable', async ({ request }) => {
  for (const [old, clean] of [
    ['/index.html', '/'], ['/about/index.html', '/about/'], ['/about.html', '/about/'],
    ['/projects/articles/index.html?lang=ru', '/projects/articles/?lang=ru'],
    ['/projects/concepts/', '/projects/playground/'], ['/projects/activities/', '/projects/articles/'],
    ['/projects/posts/', '/'],
    ['/projects/recycle-map/', '/projects/avito-charity/recycle-map/'],
  ]) {
    const response = await request.get(old, { maxRedirects: 0 });
    expect([301, 302]).toContain(response.status());
    const location = new URL(response.headers().location, response.url());
    expect(location.pathname + location.search).toBe(clean);
  }
  expect((await request.get('/missing-page/')).status()).toBe(404);
});

test('home CV and hero support partial downloads and content-based caching', async ({ page, request }) => {
  test.skip(!!process.env.SITE_URL || (!process.env.CI && process.env.TEST_VERSION_ASSETS !== '1'), 'Use a local versioned build');
  for (const lang of ['ru', 'en']) {
    await page.goto('/?lang=' + lang);
    const name = lang === 'ru' ? 'cv' : 'cv-en';
    const url = await page.locator('a[data-resume-document]').first().getAttribute('href');
    expect(url).toMatch(new RegExp('^/' + name + '\\.[a-f0-9]{12}\\.pdf$'));
    const pdf = await request.get(url);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('application/pdf');
    expect(pdf.headers()['cache-control']).toContain('immutable');
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    const stable = await request.get('/' + name + '.pdf');
    expect(stable.headers()['cache-control']).toContain('must-revalidate');
    expect((await stable.body()).equals(await pdf.body())).toBe(true);
    const clip = page.locator('.hero-video__clip');
    await expect(clip).toHaveAttribute('src', /\.[a-f0-9]{12}\.mp4$/);
    const hero = await clip.getAttribute('src');
    for (const resource of [url, hero]) {
      const part = await request.get(resource, { headers: { Range: 'bytes=0-63' } });
      expect(part.status()).toBe(206);
      expect(part.headers()['content-range']).toMatch(/^bytes 0-63\//);
      expect(part.headers()['cache-control']).toContain('immutable');
      expect(await part.body()).toHaveLength(64);
    }
  }
});

test('hosting provides country without a network lookup and keeps HTML private', async ({ request }) => {
  const response = await request.get('/');
  expect(response.headers()['cache-control']).toMatch(/private/);
  expect(response.headers()['cache-control']).toMatch(/no-cache/);
  expect(response.headersArray().filter(header => header.name.toLowerCase() === 'set-cookie').map(header => header.value).join(';'))
    .toMatch(/portfolio-country=[A-Z]{2};/);
});

test('home project link opens a case and browser back returns to the feed', async ({ page }) => {
  await page.goto('/');
  await page.locator('a.feed-card__cover').first().click();
  await expect(page).toHaveURL(/\/projects\/ozon-crm\/customer-segments\/$/);
  await expect(page.locator('h1')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.feed-card').first()).toBeVisible();
  await expect(page.locator('.page-spinner')).not.toHaveClass(/is-visible/);
});

test('a stalled image cannot keep the page behind the loading overlay', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/about/media/about-portrait*.webp', async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/about/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.page-spinner')).not.toHaveClass(/is-visible/, { timeout: 3500 });
    await expect(page.getByRole('button', { name: /Switch to Russian|Переключить на английский/ })).toBeVisible();
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('offscreen video waits for scrolling and pauses when leaving the viewport', async ({ page }) => {
  await page.goto('/projects/playground/');
  const video = page.locator('video[data-lazy-video]').last();
  await expect(video).not.toHaveAttribute('src');
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveAttribute('src', /\.mp4/);
  await expect.poll(() => video.evaluate(node => !node.paused)).toBe(true);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => video.evaluate(node => node.paused)).toBe(true);
});

test('fullscreen gallery resolves lazy responsive video and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/avito-charity/subscription/');
  const preview = page.locator('video[data-responsive-video]');
  await preview.scrollIntoViewIfNeeded();
  await expect(preview).toHaveAttribute('poster', /\.webp/);
  await expect(preview).not.toHaveAttribute('src');
  await preview.click();
  const gallery = page.locator('.case-lightbox');
  await expect(gallery).toBeVisible();
  const selected = gallery.locator('video.case-lightbox__video[src*="kind-subscription-300-flow"]').first();
  await expect(selected).toHaveAttribute('src', /\.mp4/);
  await expect(gallery.locator('video[src=""]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(gallery).not.toBeVisible();
});
