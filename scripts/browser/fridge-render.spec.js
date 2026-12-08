const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const component = path.join(root, 'components/fridge-magnets');
const art = fs.readFileSync(path.join(component, 'magnet-letters.svg'), 'utf8');
const layout = require('../../components/fridge-magnets/fridge-layout.json');
// Test the real component with fixed, unrotated poses. Every request is local
// to this fixture; neither the published nor the local shared board is used.
const fixture = { ...layout, magnets: layout.magnets.map(item => ({ ...item, rotation: 0 })) };
const state = { version: layout.version, revision: 0, magnets: fixture.magnets.map((item, z) => ({ ...item, z, revision: 0 })) };
const samples = { a: [52, 33], d: [52, 20], e: [35, 43], g: [52, 55], i: [34, 45],
  m: [11, 48], k: [19, 25], n: [16, 54], s: [35, 43], t: [33, 45] };
// Independent local, unfiltered references establish the intended face color.
const reference = art.replaceAll('filter="url(#plastic-shadow)"', '')
  .replaceAll('id="', 'id="reference-').replaceAll('href="#', 'href="#reference-')
  .replaceAll('url(#', 'url(#reference-').replace('<svg ', '<svg width="0" height="0" style="position:absolute" ');

test('real fridge preserves plastic colors in Chromium and WebKit at both sizes', async ({ page }, info) => {
  const phone = info.project.name.endsWith('phone');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('http://fridge.test/**', route => {
    const url = new URL(route.request().url());
    const file = path.join(root, url.pathname);
    if (url.pathname === '/api/fridge.php') return route.fulfill({ json: state });
    if (url.pathname.endsWith('/fridge-layout.json')) return route.fulfill({ json: fixture });
    if (url.pathname.endsWith('/magnet-letters.svg')) return route.fulfill({ contentType: 'image/svg+xml', body: art });
    if (url.pathname.endsWith('/yellow-fridge.svg')) return route.fulfill({ contentType: 'image/svg+xml', body: fs.readFileSync(file) });
    if (url.pathname === '/client.js') return route.fulfill({ contentType: 'text/javascript',
      body: fs.readFileSync(path.join(component, 'fridge-magnets.js')) });
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      ${fs.readFileSync(path.join(root, 'styles/buttons.css'), 'utf8')}
      ${fs.readFileSync(path.join(component, 'fridge-magnets.css'), 'utf8')}
      :root{--button-height:44px}body{margin:0;background:#fff}.fridge{width:${phone ? 361 : 700}px}
      .reference{display:flex;flex-wrap:wrap;background:#edcc34;width:${phone ? 361 : 700}px}
      .reference svg{width:var(--sample-size);height:var(--sample-size);margin:10px;overflow:visible}
      </style><main></main>${reference}<div class="reference">${fixture.magnets.map(item =>
        `<svg viewBox="0 0 72 88" data-reference="${item.id}"><use href="#reference-magnet-${item.id}"></use></svg>`).join('')}</div>
      <script src="/client.js"></script><script>document.querySelector('main').innerHTML=fridgeMagnets.markup();
      fridgeMagnets.mount(document.querySelector('main'));</script></html>` });
  });
  await page.goto('http://fridge.test/');
  await expect(page.locator('[data-fridge]')).toHaveAttribute('data-ready', 'true');
  const positions = await page.evaluate(samples => {
    const size = document.querySelector('.fridge__piece').getBoundingClientRect().width;
    document.documentElement.style.setProperty('--sample-size', size + 'px');
    return Object.entries(samples).flatMap(([letter, [x, y]]) => {
      const actual = document.querySelector('[data-magnet="' + letter + '"]').parentElement.getBoundingClientRect();
      const reference = document.querySelector('[data-reference="' + letter + '"]').getBoundingClientRect();
      // The square SVG centres its 72×88 viewBox with meet. Manual mapping also
      // avoids WebKit's getScreenCTM omission of individual CSS translates.
      return [['actual', actual], ['reference', reference]].map(([kind, rect]) => ({ kind, letter,
        x: rect.left + rect.width / 2 + (x - 36) * rect.width / 88,
        y: rect.top + rect.height / 2 + (y - 44) * rect.height / 88 }));
    });
  }, samples);
  const screenshot = await page.screenshot({ fullPage: true, path: info.outputPath('plastic-colors.png') });
  const colors = await page.evaluate(async ({ data, positions, density }) => {
    const image = new Image(); image.src = data; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    return positions.map(point => {
      const pixels = ctx.getImageData(Math.round(point.x * density) - 1, Math.round(point.y * density) - 1, 3, 3).data;
      const rgb = [0, 1, 2].map(channel => Math.round(Array.from({ length: 9 }, (_, i) => pixels[i * 4 + channel]).reduce((a, b) => a + b) / 9));
      return { kind: point.kind, letter: point.letter, rgb };
    });
  }, { data: 'data:image/png;base64,' + screenshot.toString('base64'), positions, density: info.project.use.deviceScaleFactor });
  for (const item of colors.filter(item => item.kind === 'actual')) {
    const face = colors.find(candidate => candidate.kind === 'reference' && candidate.letter === item.letter);
    const difference = Math.max(...item.rgb.map((value, i) => Math.abs(value - face.rgb[i])));
    expect(difference, JSON.stringify({ letter: item.letter, actual: item.rgb, intended: face.rgb })).toBeLessThanOrEqual(4);
  }
});
