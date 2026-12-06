const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'projects/ozon-crm/customer-segments/index.html'), 'utf8');
const section = source.match(/<section class="case-block cg" id="problems"[\s\S]*?<\/section>/)[0];
// Render the real bilingual section and shared DS, independent of page transitions.
const fixture = `<!doctype html><html><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script src="/site/languages/english-copy.js"></script>
  <script src="/site/languages/editorial-copy.js"></script>
  <script src="/site/languages/russian-copy.js"></script>
  <script src="/site/language.js"></script>
  <link rel="stylesheet" href="/styles/scale.css">
  <link rel="stylesheet" href="/styles/fonts.css">
  <link rel="stylesheet" href="/styles/typography.css">
  <link rel="stylesheet" href="/components/case-grid/case-grid.css">
  <link rel="stylesheet" href="/components/case-problem-banners/case-problem-banners.css">
  ${source.match(/<style>[\s\S]*?<\/style>/)[0]}
  </head><body style="background: white">
  <div style="height: 1200px"></div><main class="case case--grid">${section}</main>
  <h3 class="text-h3" id="ds-heading">DS</h3><p class="text-body" id="ds-body">DS</p>
  <div style="height: 1200px"></div>
  <script src="/components/case-problem-banners/case-problem-banners.js"></script>
  <script src="/site/typography-rules.js"></script></body></html>`;

test.beforeEach(async ({ page }) => {
  await page.route('http://problem-banners.test/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
    const file = path.resolve(root, '.' + url.pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
    const contentType = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[path.extname(file)];
    await route.fulfill({ body: fs.readFileSync(file), contentType });
  });
});

test('Figma sizes, proportional artwork and clear text at every layout/font boundary in RU and EN', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const widths = test.info().project.name === 'mobile' ? [320, 375, 390, 599, 600, 699] : [700, 849, 850, 999, 1000, 1279, 1280, 1440, 1920, 2560];
  for (const width of widths) for (const language of ['ru', 'en']) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('http://problem-banners.test/?lang=' + language);
    await page.evaluate(() => document.fonts.ready);
    const geometry = await page.locator('.case-problem-banner').evaluateAll(nodes => nodes.map(node => {
      const rect = element => {
        const r = element.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
      };
      const properties = element => {
        const css = getComputedStyle(element);
        return ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'].map(key => css[key]);
      };
      return {
        card: rect(node), copy: rect(node.querySelector('.case-problem-banner__copy')),
        art: rect(node.querySelector('svg')), title: rect(node.querySelector('h3')), body: rect(node.querySelector('p')),
        titleFont: properties(node.querySelector('h3')), bodyFont: properties(node.querySelector('p')),
        dsTitleFont: properties(document.querySelector('#ds-heading')), dsBodyFont: properties(document.querySelector('#ds-body')),
        background: getComputedStyle(node).backgroundColor, ink: getComputedStyle(node).color,
      };
    }));
    expect(geometry).toHaveLength(3);
    for (const item of geometry) {
      const context = `${width}px ${language}`;
      expect(item.art.width, context + ': undistorted square SVG').toBeCloseTo(item.art.height, 1);
      expect(item.art.right).toBeLessThanOrEqual(item.card.right + .1);
      expect(item.art.bottom).toBeCloseTo(item.card.bottom, 1);
      expect(item.copy.x - item.card.x).toBeCloseTo(width < 700 ? 24 : 32, 1);
      expect(item.copy.y - item.card.y).toBeCloseTo(width < 700 ? 20 : 24, 1);
      expect(item.title.right).toBeLessThanOrEqual(item.copy.right + .1);
      expect(item.body.right).toBeLessThanOrEqual(item.copy.right + .1);
      expect(item.body.bottom).toBeLessThanOrEqual(item.card.bottom + .1);
      expect(width < 700 ? item.copy.bottom <= item.art.y + .1 : item.copy.right <= item.art.x + .1,
        context + ': text and artwork have separate space').toBe(true);
      expect(item.titleFont).toEqual(item.dsTitleFont);
      expect(item.bodyFont).toEqual(item.dsBodyFont);
    }
    expect(geometry.map(item => item.background)).toEqual(['rgb(243, 244, 246)', 'rgb(25, 57, 254)', 'rgb(43, 43, 43)']);
    expect(geometry.map(item => item.ink)).toEqual(['rgb(0, 0, 0)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
    const [first, second, third] = geometry;
    if (width >= 1000) {
      expect(first.card.y).toBeCloseTo(second.card.y, 1);
      expect(second.card.x - first.card.right).toBeCloseTo(16, 1);
      expect(third.card.y - first.card.bottom).toBeCloseTo(16, 1);
    } else {
      expect(second.card.y - first.card.bottom).toBeCloseTo(16, 1);
      expect(third.card.y - second.card.bottom).toBeCloseTo(16, 1);
    }
    // Independent dimensions from the three supplied Figma frames.
    if ([375, 850, 1440].includes(width)) {
      const expected = { 375: [343, 520, 343], 850: [802, 350, 350], 1440: [680, 400, 293] }[width];
      expect(first.card.width).toBeCloseTo(expected[0], 1);
      expect(first.card.height).toBeCloseTo(expected[1], 1);
      expect(first.art.width).toBeCloseTo(expected[2], 1);
      if (width === 1440) {
        expect(third.card.width).toBeCloseTo(1376, 1);
        expect(third.card.height).toBeCloseTo(400, 1);
        expect(third.art.width).toBeCloseTo(400, 1);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test('arrow contours cover the subpixel joins between exported tiles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://problem-banners.test/?lang=ru');
  const joins = await page.locator('[data-problem-banner="action"] svg').evaluate(svg => {
    // Sample the real hairline gaps in the original export, including white /
    // pink joins. They must stay filled at any zoom and device pixel ratio.
    return [[240, 162.155], [240, 149.8429], [150, 126.4529], [132.9579, 120], [222.8279, 120]].map(([x, y]) => {
      const point = svg.createSVGPoint(); point.x = x; point.y = y;
      return Array.from(svg.querySelectorAll('rect, path')).some(shape => shape.isPointInFill(point));
    });
  });
  expect(joins, 'no open joins inside the arrow silhouette').toEqual([true, true, true, true, true]);
});

test('pixel arrow has no seams between adjoining white or pink tiles', async ({ page }) => {
  for (const motion of ['reduce', 'no-preference']) for (const width of [1440, 850, 375]) {
    await page.emulateMedia({ reducedMotion: motion });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('http://problem-banners.test/?lang=ru');
    const banner = page.locator('[data-problem-banner="action"]');
    await banner.scrollIntoViewIfNeeded();
    if (motion === 'no-preference') {
      await expect(banner).toHaveClass(/is-animated/);
      await expect.poll(() => banner.evaluate(node => node.getAnimations({ subtree: true })
        .filter(animation => !animation.id.startsWith('banner-idle-'))
        .every(animation => animation.playState === 'finished'))).toBe(true);
    }
    const png = await banner.locator('svg').screenshot({ path: test.info().outputPath(`arrow-${width}-${motion}.png`) });
    const seams = await page.evaluate(async data => {
      const image = new Image();
      image.src = data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const scale = canvas.width / 293;
      // These regions lie inside uninterrupted flat fills in the design,
      // crossing several exported rectangle boundaries, away from the contour.
      return [
        { x1: 238, x2: 248, y1: 141, y2: 171, color: [255, 255, 255] },
        { x1: 150, x2: 180, y1: 108, y2: 134, color: [255, 130, 249] },
      ].map(region => {
        let dirty = 0;
        for (let y = Math.ceil(region.y1 * scale); y < Math.floor(region.y2 * scale); y++) {
          for (let x = Math.ceil(region.x1 * scale); x < Math.floor(region.x2 * scale); x++) {
            const offset = (y * canvas.width + x) * 4;
            if (region.color.some((channel, index) => pixels[offset + index] !== channel)) dirty++;
          }
        }
        return dirty;
      });
    }, 'data:image/png;base64,' + png.toString('base64'));
    expect(seams, width + 'px: no background-colored hairlines inside the arrow').toEqual([0, 0]);
  }
});

test('scroll triggers once at 30%, preserves artwork and respects the per-card delay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto('http://problem-banners.test/?lang=ru');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('.case-problem-banner');
  await expect(cards.first()).toHaveClass(/is-motion-ready/);
  await expect(page.locator('.is-animated')).toHaveCount(0);
  await page.evaluate(() => {
    window.bannerStarts = [];
    document.addEventListener('animationstart', event => window.bannerStarts.push(event.animationName));
    const top = document.querySelector('.case-problem-banner').getBoundingClientRect().top + scrollY;
    scrollTo(0, top - innerHeight + 80); // 20% of the 400px card.
  });
  await page.waitForTimeout(100);
  await expect(page.locator('.is-animated')).toHaveCount(0);
  await page.evaluate(() => scrollBy(0, 60)); // 35%: first two cards enter, third remains below.
  await expect(cards.nth(0)).toHaveClass(/is-animated/);
  await expect(cards.nth(1)).toHaveClass(/is-animated/);
  await expect(cards.nth(2)).not.toHaveClass(/is-animated/);
  expect(await cards.nth(1).locator('[data-banner-motion="arrow"]').evaluateAll(nodes =>
    nodes.map(node => getComputedStyle(node).animationDelay).sort())).toEqual(['0.15s', '0.21s']);
  await cards.nth(2).scrollIntoViewIfNeeded();
  await expect(cards.nth(2)).toHaveClass(/is-animated/);
  await page.waitForTimeout(1000);
  const count = await page.evaluate(() => window.bannerStarts.length);
  await page.evaluate(() => scrollTo(0, 0));
  await cards.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.bannerStarts.length)).toBe(count);
  const original = ['segments', 'action', 'stages'].map(name => fs.readFileSync(path.join(root,
    `projects/ozon-crm/customer-segments/media/problems/problem-${name}.svg`), 'utf8'));
  const intact = await cards.evaluateAll((nodes, originals) => nodes.every((node, index) => {
    const svg = node.querySelector('svg');
    const expected = new DOMParser().parseFromString(originals[index], 'image/svg+xml').documentElement;
    const geometry = art => Array.from(art.querySelectorAll('path:not([data-banner-repeat]), circle:not([data-banner-repeat]), rect:not([data-banner-repeat])'), shape =>
      shape.tagName + Array.from(shape.attributes).filter(attr => attr.name !== 'style' && !attr.name.startsWith('data-banner-'))
        .map(attr => attr.name + '=' + attr.value).sort().join(';')).sort();
    return svg.getAttribute('viewBox') === expected.getAttribute('viewBox') &&
      svg.getAttribute('width') === expected.getAttribute('width') && svg.getAttribute('height') === expected.getAttribute('height') &&
      JSON.stringify(geometry(svg)) === JSON.stringify(geometry(expected));
  }), original);
  expect(intact, 'all source shape attributes, fills, viewBoxes and root dimensions survive animation grouping').toBe(true);
});

test('cluster crossfades paired circles between complete 3x3 positions above a full gray grid', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://problem-banners.test/?lang=ru');
  const banner = page.locator('[data-problem-banner="segments"]');
  await banner.scrollIntoViewIfNeeded();
  await expect(banner).toHaveClass(/is-animated/);
  const result = await banner.evaluate(node => {
    const animations = node.getAnimations({ subtree: true });
    animations.forEach(animation => { animation.pause(); if (!animation.id) animation.currentTime = 2000; });
    function sample(time) {
      animations.filter(animation => animation.id).forEach(animation => { animation.currentTime = 1190 + time; });
      const banks = Array.from(node.querySelectorAll('[data-banner-idle^="cluster-"]'), bank =>
        Array.from(bank.children, dot => ({ opacity: Number(getComputedStyle(dot).opacity),
          x: dot.cx.baseVal.value + new DOMMatrix(getComputedStyle(bank).transform).m41,
          y: dot.cy.baseVal.value + new DOMMatrix(getComputedStyle(bank).transform).m42 })));
      return banks;
    }
    return { gray: node.querySelectorAll('circle[r="2.5"]').length,
      initial: sample(0), midpoint: sample(1000), relocated: sample(2200) };
  });
  expect(result.gray).toBe(64);
  for (let index = 0; index < 9; index++) {
    expect(result.midpoint[0][index].opacity + result.midpoint[1][index].opacity).toBeCloseTo(1, 3);
  }
  const old = result.initial.flat().filter(dot => dot.opacity > .99);
  const current = result.relocated.flat().filter(dot => dot.opacity > .99);
  expect(old).toHaveLength(9);
  expect(current).toHaveLength(9);
  const xs = [...new Set(current.map(dot => dot.x))].sort((a, b) => a - b);
  const ys = [...new Set(current.map(dot => dot.y))].sort((a, b) => a - b);
  expect(xs).toHaveLength(3); expect(ys).toHaveLength(3);
  expect(xs[1] - xs[0]).toBe(31); expect(xs[2] - xs[1]).toBe(31);
  expect(ys[1] - ys[0]).toBe(31); expect(ys[2] - ys[1]).toBe(31);
  expect(current.map(dot => [dot.x, dot.y])).not.toEqual(old.map(dot => [dot.x, dot.y]));
});

test('moving blue circles cover gray dots in both animation layers, including the bottom grid row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://problem-banners.test/?lang=ru');
  const banner = page.locator('[data-problem-banner="segments"]');
  await banner.scrollIntoViewIfNeeded();
  await expect(banner).toHaveClass(/is-animated/);
  for (const active of ['cluster-primary', 'cluster-secondary']) {
    await banner.evaluate((node, active) => {
      node.getAnimations({ subtree: true }).forEach(animation => {
        animation.pause();
        if (animation.id) {
          const target = animation.effect.target;
          const value = target.tagName === 'g' ? { transform: 'translate(31px, 62px)' }
            : { opacity: target.parentElement.getAttribute('data-banner-idle') === active ? 1 : 0 };
          animation.effect.setKeyframes([{ ...value, offset: 0 }, { ...value, offset: 1 }]);
        }
        animation.currentTime = 3000;
      });
    }, active);
    const png = await banner.locator('svg').screenshot();
    const colors = await page.evaluate(async data => {
      const image = new Image(); image.src = data; await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
      const scale = canvas.width / 293;
      return [194, 225, 256].flatMap(y => [194, 225, 256].map(x =>
        Array.from(context.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data).slice(0, 3)));
    }, 'data:image/png;base64,' + png.toString('base64'));
    expect(colors, active + ': no gray pinholes in opaque blue circles').toEqual(Array(9).fill([25, 57, 254]));
  }
});

test('only loose arrow pixels fade; complete snowflakes rotate at independent speeds', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://problem-banners.test/?lang=ru');
  await page.locator('[data-problem-banner="action"]').scrollIntoViewIfNeeded();
  await page.locator('[data-problem-banner="stages"]').scrollIntoViewIfNeeded();
  const loops = await page.locator('.cg-banners').evaluate(node =>
    node.getAnimations({ subtree: true }).filter(animation => animation.id).map(animation => ({
      type: animation.effect.target.getAttribute('data-banner-idle'),
      tag: animation.effect.target.tagName,
      duration: animation.effect.getTiming().duration,
      delay: animation.effect.getTiming().delay,
      infinite: animation.effect.getTiming().iterations === Infinity,
      frames: animation.effect.getKeyframes().map(frame => ({ opacity: frame.opacity, transform: frame.transform })),
    })));
  const pixels = loops.filter(loop => loop.type === 'pixel');
  const stars = loops.filter(loop => loop.type === 'star');
  expect(pixels).toHaveLength(6); expect(stars).toHaveLength(3);
  expect(pixels.every(loop => loop.tag === 'rect' && loop.infinite && loop.frames.some(frame => frame.opacity === '0'))).toBe(true);
  expect(stars.every(loop => loop.tag === 'g' && loop.infinite && loop.frames.some(frame => /360deg/.test(frame.transform)))).toBe(true);
  expect(new Set(pixels.map(loop => loop.duration)).size).toBeGreaterThan(1);
  expect(new Set(stars.map(loop => loop.duration)).size).toBeGreaterThan(1);
  expect(new Set(stars.map(loop => loop.delay)).size).toBe(3);
});

test('ambient motion pauses offscreen and in hidden tabs, then resumes without restarting', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://problem-banners.test/?lang=ru');
  const banner = page.locator('[data-problem-banner="segments"]');
  await banner.scrollIntoViewIfNeeded();
  await expect(banner).toHaveClass(/is-animated/);
  const states = () => banner.evaluate(node => node.getAnimations({ subtree: true }).filter(animation => animation.id)
    .map(animation => ({ time: animation.currentTime, state: animation.playState })));
  await expect.poll(async () => (await states()).every(animation => animation.state === 'running')).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(async () => (await states()).every(animation => animation.state === 'paused')).toBe(true);
  const paused = await states();
  await page.waitForTimeout(180);
  expect(await states()).toEqual(paused);
  await banner.scrollIntoViewIfNeeded();
  await expect.poll(async () => (await states()).every(animation => animation.state === 'running')).toBe(true);
  await page.waitForTimeout(150);
  expect((await states())[0].time).toBeGreaterThan(paused[0].time + 80);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await states()).every(animation => animation.state === 'paused')).toBe(true);
  const hidden = await states();
  await page.waitForTimeout(180);
  expect(await states()).toEqual(hidden);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await states()).every(animation => animation.state === 'running')).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => (await states()).length).toBe(0);
  await expect(banner.locator('[data-banner-repeat]')).toHaveCount(0);
  await expect(banner).not.toHaveClass(/is-motion-ready/);
});

test('complete artwork remains visible without motion, IntersectionObserver or JavaScript', async ({ browser }) => {
  for (const mode of ['reduce', 'no-observer', 'no-script', 'change-preference']) {
    const context = await browser.newContext({ viewport: { width: 850, height: 1000 },
      reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference', javaScriptEnabled: mode !== 'no-script' });
    const page = await context.newPage();
    await page.route('http://problem-banners.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
      const file = path.resolve(root, '.' + url.pathname);
      return route.fulfill({ body: fs.readFileSync(file), contentType: { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[path.extname(file)] });
    });
    if (mode === 'no-observer') await page.addInitScript(() => { delete window.IntersectionObserver; });
    await page.goto('http://problem-banners.test/');
    if (mode === 'change-preference') {
      await expect(page.locator('.is-motion-ready')).toHaveCount(3);
      await page.emulateMedia({ reducedMotion: 'reduce' });
    }
    await expect(page.locator('.is-motion-ready')).toHaveCount(0);
    await expect(page.locator('svg')).toHaveCount(3);
    const visible = await page.locator('svg').evaluateAll(svgs => svgs.every(svg =>
      Array.from(svg.querySelectorAll('path, circle, rect')).every(shape => {
        const css = getComputedStyle(shape);
        return css.opacity === '1' && css.transform === 'none' && css.animationName === 'none';
      })));
    expect(visible, mode).toBe(true);
    await context.close();
  }
});
