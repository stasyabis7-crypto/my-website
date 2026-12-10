const { test, expect } = require('@playwright/test');

const api = '/api/fridge.php';
const state = async request => {
  const response = await request.get(api);
  expect(response.ok()).toBe(true);
  return response.json();
};
async function setMagnet(request, id, pose) {
  const current = (await state(request)).magnets.find(item => item.id === id);
  const response = await request.post(api, { data: { id, x: current.x, y: current.y,
    rotation: current.rotation, ...pose, expectedRevision: current.revision } });
  expect(response.status()).toBe(200);
  return response.json();
}
async function open(page, language = 'en') {
  await page.goto('/?lang=' + language);
  await expect(page.locator('[data-fridge]')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-fridge]').scrollIntoViewIfNeeded();
}
async function drag(page, id, x, y) {
  const button = page.locator('[data-magnet="' + id + '"]');
  const from = await button.boundingBox();
  const piece = await button.locator('..').boundingBox();
  const board = await page.locator('.fridge__board').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(board.x + piece.width / 2 + x * (board.width - piece.width),
    board.y + piece.height / 2 + y * (board.height - piece.height), { steps: 12 });
  await page.mouse.up();
}
async function overlap(page) {
  const moving = page.locator('[data-magnet-piece="a"]');
  const neighbour = page.locator('[data-magnet-piece="d"]');
  const from = await moving.boundingBox();
  const target = await neighbour.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  // The held letter follows the pointer directly, even over another letter.
  const held = await moving.boundingBox();
  expect(held.x).toBeCloseTo(target.x, 0);
  expect(held.y).toBeCloseTo(target.y, 0);
  expect(await moving.evaluate(piece => piece.getAnimations().length)).toBe(0);
  await page.mouse.up();
  return target;
}

test.beforeEach(async ({ request, baseURL, page }) => {
  // These tests mutate a board; they never run against the published website.
  test.skip(!['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname), 'Local shared fridge only');
  await page.route(/https:\/\/(?:mc\.yandex\.(?:ru|com)|www\.googletagmanager\.com|www\.google-analytics\.com)\//,
    route => route.fulfill({ status: 204, body: '' }));
  const layout = await (await request.get('/components/fridge-magnets/fridge-layout.json')).json();
  for (const magnet of layout.magnets) await setMagnet(request, magnet.id, { x: magnet.x, y: magnet.y, rotation: magnet.rotation });
});

test('full-width SVG door, ten scattered magnets, empty centre and no case/fullscreen link', async ({ page }) => {
  await open(page);
  await expect(page.locator('.fridge-card a')).toHaveCount(0);
  await expect(page.locator('.fridge__magnet')).toHaveCount(10);
  await expect.poll(() => page.locator('.fridge__illustration').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(page.locator('#fridge-title')).toHaveText('What word can you find on my fridge?');
  const geometry = await page.locator('[data-fridge]').evaluate(root => {
    const door = root.querySelector('.fridge__illustration').getBoundingClientRect();
    const slot = root.getBoundingClientRect();
    return { doorWidth: door.width, slotWidth: slot.width, ratio: slot.width / slot.height,
      sizes: [...root.querySelectorAll('button')].map(button => ({ width: button.offsetWidth, height: button.offsetHeight })),
      y: [...root.querySelectorAll('button')].map(button => button.getBoundingClientRect().top) };
  });
  expect(geometry.doorWidth).toBeCloseTo(geometry.slotWidth, 1);
  expect(geometry.ratio).toBeCloseTo(.75, 2);
  expect(geometry.sizes.every(size => size.width >= 44 && size.height >= 44)).toBe(true);
  expect(new Set(geometry.y).size).toBeGreaterThan(7);
});

test('private server storage and database configuration cannot be downloaded', async ({ request }) => {
  for (const file of ['storage/state.json', 'storage/state.lock', 'config.php', 'schema.sql', 'file-store.php']) {
    expect((await request.get('/api/fridge/' + file)).status()).toBe(403);
  }
});

test('grab cursor persists outside the magnet during capture and clears on release, Escape and blur', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'Mouse cursor');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const before = await state(request);
  const button = page.locator('[data-magnet="a"]');
  const html = page.locator('html');
  async function grab() {
    const box = await button.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (const target of [button, button.locator('svg'), button.locator('use')]) await expect(target).toHaveCSS('cursor', 'grab');
    await page.mouse.down();
    await expect(html).toHaveAttribute('data-fridge-dragging', '');
    await page.mouse.move(10, 120, { steps: 4 });
    expect(await page.evaluate(() => getComputedStyle(document.elementFromPoint(10, 120)).cursor)).toBe('grabbing');
  }
  async function released() {
    await expect(html).not.toHaveAttribute('data-fridge-dragging', '');
    expect(await page.evaluate(() => getComputedStyle(document.elementFromPoint(10, 120)).cursor)).not.toBe('grabbing');
  }
  await grab();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await released();
  expect(await state(request)).toEqual(before);
  await grab();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await released();
  expect(await state(request)).toEqual(before);
  await grab();
  await page.mouse.up();
  await released();
  await expect.poll(async () => (await state(request)).revision).toBeGreaterThan(before.revision);
});

test('drag persists for another browser and survives switching both languages', async ({ page, browser, request }) => {
  await open(page);
  await drag(page, 'a', .45, .05);
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'a').y).toBeLessThan(.08);
  const saved = (await state(request)).magnets.find(item => item.id === 'a');
  await open(page, 'ru');
  await expect(page.locator('#fridge-title')).toHaveText('Какое слово вы можете найти на моём холодильнике?');
  const other = await browser.newContext();
  try {
    const visitor = await other.newPage();
    await open(visitor, 'en');
    await expect.poll(() => visitor.locator('[data-magnet="a"]').getAttribute('aria-description')).toBe('Position: 45%, 5%');
    expect((await state(request)).magnets.find(item => item.id === 'a')).toEqual(saved);
  } finally { await other.close(); }
});

test('overlapping letters glide apart and a moving neighbour can be grabbed without a jump', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await setMagnet(request, 'a', { x: .1, y: 0 });
  await setMagnet(request, 'd', { x: .58, y: 0 });
  await open(page);
  const before = await overlap(page);
  const neighbour = page.locator('[data-magnet-piece="d"]');
  // Freeze partway through a real separation so the interruption is repeatable.
  const intermediate = await neighbour.evaluate(piece => {
    const motion = piece.getAnimations()[0];
    if (!motion) return null;
    motion.pause();
    motion.currentTime = motion.effect.getTiming().duration / 4;
    return { visual: piece.getBoundingClientRect().left,
      target: piece.parentElement.getBoundingClientRect().left + parseFloat(piece.style.left) };
  });
  expect(intermediate).not.toBeNull();
  expect(Math.abs(intermediate.target - before.x)).toBeGreaterThan(10);
  expect(Math.abs(intermediate.visual - before.x)).toBeGreaterThan(1);
  expect(Math.abs(intermediate.visual - before.x)).toBeLessThan(Math.abs(intermediate.target - before.x));
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'a').x).toBeCloseTo(.58, 2);
  // Saving the drop must not restart or discard the ongoing separation.
  expect(await neighbour.evaluate(piece => piece.getAnimations()[0]?.playState)).toBe('paused');
  const rect = await neighbour.boundingBox();
  // The dropped letter is above d and may still cover its centre while it
  // glides away. Grab d only once that point actually belongs to d.
  await expect.poll(() => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-magnet]')?.dataset.magnet,
    { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })).toBe('d');
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  const grabbed = await neighbour.boundingBox();
  expect(grabbed.x).toBeCloseTo(rect.x, 0);
  expect(grabbed.y).toBeCloseTo(rect.y, 0);
  expect(await neighbour.evaluate(piece => piece.getAnimations().length)).toBe(0);
  await page.mouse.move(rect.x + rect.width / 2 + 15, rect.y + rect.height / 2 + 8);
  const following = await neighbour.boundingBox();
  expect(following.x).toBeCloseTo(rect.x + 15, 0);
  expect(following.y).toBeCloseTo(rect.y + 8, 0);
  await page.mouse.up();
  await expect.poll(() => page.locator('.fridge__board').evaluate(board => board.getAnimations({ subtree: true }).length)).toBe(0);
});

test('reduced motion separates overlapping letters immediately', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setMagnet(request, 'a', { x: .1, y: 0 });
  await setMagnet(request, 'd', { x: .58, y: 0 });
  await open(page);
  const before = await overlap(page);
  const neighbour = page.locator('[data-magnet-piece="d"]');
  const after = await neighbour.boundingBox();
  expect(Math.abs(after.x - before.x)).toBeGreaterThan(10);
  expect(await page.locator('.fridge__board').evaluate(board => board.getAnimations({ subtree: true }).length)).toBe(0);
  const active = await page.locator('[data-magnet-piece="a"]').boundingBox();
  expect(Math.abs(active.x - after.x)).toBeGreaterThanOrEqual(after.width - .5);
});

test('letter art grows with the door, keeps a touch target, and can be grabbed outside the 44px control', async ({ page, request }) => {
  await open(page);
  const measurements = [];
  for (const width of [320, 390, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.locator('[data-fridge]').scrollIntoViewIfNeeded();
    const piece = page.locator('[data-magnet-piece="d"]');
    const box = await piece.boundingBox();
    const art = await piece.locator('svg').evaluate(svg => ({ width: svg.clientWidth, height: svg.clientHeight }));
    expect(art.width).toBeCloseTo(box.width, 0);
    expect(art.height).toBeCloseTo(box.height, 0);
    expect(box.width).toBeGreaterThanOrEqual(44);
    measurements.push(box.width);
  }
  expect(measurements[0]).toBeLessThan(50);
  expect(measurements[1]).toBeLessThan(60);
  expect(measurements[3]).toBeGreaterThan(85);
  expect(measurements[4]).toBeGreaterThan(measurements[3] * 1.5);
  // The ascender of d extends beyond the native central control at this size.
  // A real painted part of the SVG must still start dragging.
  const piece = await page.locator('[data-magnet-piece="d"]').boundingBox();
  const original = (await state(request)).magnets.find(item => item.id === 'd');
  const angle = original.rotation * Math.PI / 180;
  const localX = (52 / 72 - .5) * piece.width, localY = (17 / 88 - .5) * piece.height;
  const x = piece.x + piece.width / 2 + localX * Math.cos(angle) - localY * Math.sin(angle);
  const y = piece.y + piece.height / 2 + localX * Math.sin(angle) + localY * Math.cos(angle);
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 25, y - 25, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'd').revision).toBeGreaterThan(original.revision);
});

test('select-and-place and keyboard work without browser storage; cancelled drags do not save', async ({ page, request }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Disabled', 'SecurityError'); } });
  });
  await open(page);
  const before = await state(request);
  const c = page.locator('[data-magnet="a"]');
  await c.click();
  await page.locator('.fridge__board').click({ position: { x: 90, y: 25 } });
  await expect.poll(async () => (await state(request)).revision).toBeGreaterThan(before.revision);
  await c.focus();
  const moved = (await state(request)).magnets.find(item => item.id === 'a');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('r');
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'a').rotation).toBe(moved.rotation + 3);
  const committed = await state(request);
  const rect = await c.boundingBox();
  await page.mouse.move(rect.x + 22, rect.y + 22);
  await page.mouse.down();
  await page.mouse.move(rect.x + 50, rect.y + 35);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await state(request)).toEqual(committed);
});

test('a failed save stays queued across RU/EN reload and is sent after the connection returns', async ({ page, request }) => {
  await open(page);
  await page.route('**/api/fridge.php', route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
  await drag(page, 'e', .55, .04);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('stasyabis-fridge-v2')).pending.length)).toBe(1);
  await expect(page.locator('[data-fridge-notice]')).toBeVisible();
  await page.unroute('**/api/fridge.php');
  await open(page, 'ru');
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'e').y).toBeLessThan(.07);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('stasyabis-fridge-v2')).pending.length)).toBe(0);
});

test('narrow screens keep magnets on the door without saving a resized arrangement', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [index, id] of ['i', 'd', 'e', 'a'].entries()) await setMagnet(request, id, { x: .20 + index * .09, y: 0 });
  await open(page);
  const before = await state(request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('[data-fridge]').scrollIntoViewIfNeeded();
    const boxes = await page.locator('.fridge__board').evaluate(board => {
      const bounds = board.getBoundingClientRect();
      return [...board.children].map(node => { const rect = node.getBoundingClientRect();
        return { id: node.dataset.magnetPiece, left: rect.left - bounds.left, top: rect.top - bounds.top,
          right: rect.right - bounds.right, bottom: rect.bottom - bounds.bottom }; });
    });
    expect(boxes.every(box => box.left >= -.5 && box.top >= -.5 && box.right <= .5 && box.bottom <= .5)).toBe(true);
    const word = ['i', 'd', 'e', 'a'].map(id => boxes.find(box => box.id === id));
    expect(word.every((box, i) => !i || box.left > word[i - 1].left)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(await state(request)).toEqual(before);
});

test('touch dragging saves and swiping the empty door scrolls the page', async ({ page, request, context, isMobile }) => {
  test.skip(!isMobile, 'Touch viewport');
  await open(page);
  const c = await page.locator('[data-magnet="a"]').boundingBox();
  const board = await page.locator('.fridge__board').boundingBox();
  const client = await context.newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x + 22, y: c.y + 22 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: board.x + 90, y: board.y + 25 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await state(request)).magnets.find(item => item.id === 'a').y).toBeLessThan(.1);
  // Leave room to scroll below the gesture (the interactive card is last).
  // The setup must not keep smooth-scrolling upwards during the swipe.
  await page.evaluate(() => window.scrollBy({ top: -180, behavior: 'instant' }));
  const door = await page.locator('.fridge__illustration').boundingBox();
  const scroll = await page.evaluate(() => scrollY);
  const start = { x: door.x + door.width * .6, y: door.y + door.height * .4 };
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let i = 1; i <= 8; i++) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x, y: start.y - i * 12 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll + 15);
});
