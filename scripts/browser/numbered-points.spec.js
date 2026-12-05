const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'projects/avito-charity/recycle-map/index.html'), 'utf8');
const sections = ['goals', 'problems', 'next'].map(id =>
  source.match(new RegExp('<section class="[^"]*" id="' + id + '"[\\s\\S]*?</section>'))[0]).join('\n');
// Render the real numbered blocks with their actual typography and grid. The
// fixture keeps these layout checks independent of hosting and page loading.
const fixture = `<!doctype html><html><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script src="/site/languages/english-copy.js"></script>
  <script src="/site/languages/editorial-copy.js"></script>
  <script src="/site/languages/russian-copy.js"></script>
  <script src="/site/language.js"></script>
  <link rel="stylesheet" href="/styles/typography.css">
  <link rel="stylesheet" href="/styles/fonts.css">
  <link rel="stylesheet" href="/components/case-grid/case-grid.css">
  ${source.match(/<style>[\s\S]*?<\/style>/)[0]}
  </head><body><main class="case case--grid">${sections}</main>
  <script src="/site/typography-rules.js"></script></body></html>`;

test('numbered headings align independently of title wrapping in RU and EN', async ({ page }) => {
  await page.route('http://case-grid.test/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
    const file = path.resolve(root, '.' + url.pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
    const contentType = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[path.extname(file)];
    await route.fulfill({ body: fs.readFileSync(file), contentType });
  });
  const mobile = page.viewportSize().width < 700;
  const widths = mobile ? [390, 650] : [1440, 1920, 2560];
  for (const width of widths) for (const language of ['ru', 'en']) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('http://case-grid.test/?lang=' + language);
    await page.evaluate(() => document.fonts.ready);
    const items = await page.locator('.cg-item:has(> .cg-item__body)').evaluateAll(nodes => nodes.map(node => {
      const number = node.querySelector('.cg-item__num').getBoundingClientRect();
      const heading = node.querySelector('.cg-item__text').getBoundingClientRect();
      return { title: node.querySelector('.cg-item__text').textContent, topOffset: heading.top - number.top };
    }));
    expect(items).toHaveLength(6);
    if (mobile) for (const item of items) {
      expect(Math.abs(item.topOffset), `${width}px ${language}: number and heading must share their top edge (${item.title})`).toBeLessThanOrEqual(1);
    }
    else {
      const rows = await page.locator('#problems, #next').evaluateAll(nodes => nodes.map(node =>
        Array.from(node.querySelectorAll('.cg-item__num'), number => number.getBoundingClientRect().top)));
      for (const row of rows) expect(Math.max(...row) - Math.min(...row)).toBeLessThanOrEqual(1);
    }
    const goalLines = await page.locator('#goals .cg-item__text').evaluateAll(nodes => nodes.map(node =>
      node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)));
    for (const lines of goalLines) expect(lines, `${width}px ${language}: each goal must occupy two lines`).toBeCloseTo(2, 1);
    const gaps = await page.locator('#goals').evaluate(section => {
      const items = section.querySelectorAll('.cg-item');
      const intro = section.querySelector('.cg-intro').getBoundingClientRect();
      const firstNumber = items[0].querySelector('.cg-item__num').getBoundingClientRect();
      const last = items[items.length - 1];
      const lastContentBottom = Math.max(...Array.from(last.children, child => child.getBoundingClientRect().bottom));
      return { before: firstNumber.top - intro.bottom, after: last.nextElementSibling.getBoundingClientRect().top - lastContentBottom };
    });
    expect(Math.abs(gaps.before - gaps.after), `${width}px ${language}: equal spacing before and after the numbered goals`).toBeLessThanOrEqual(1);
  }
});
