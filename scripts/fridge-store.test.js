const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { createFridgeHandler, initialState } = require('./fridge-store');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fridge-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'state.json');
  let handler = createFridgeHandler(file);
  return {
    restart() { handler = createFridgeHandler(file); },
    seed(state) { fs.writeFileSync(file, JSON.stringify(state)); },
    async call(body, options = {}) {
      const request = Readable.from(body === undefined ? [] : [typeof body === 'string' ? body : JSON.stringify(body)]);
      request.method = options.method || (body === undefined ? 'GET' : 'POST');
      request.headers = { host: 'localhost:8000', 'content-type': 'application/json', ...options.headers };
      let result;
      await handler(request, { writeHead(status, headers) { result = { status, headers }; this.headersSent = true; },
        end(value) { result.body = JSON.parse(value); } });
      return result;
    }
  };
}
const patch = (id, x = .4, y = .2, expectedRevision = 0) => ({ id, x, y, rotation: -7, expectedRevision });

test('one shared arrangement survives storage restart and language query changes', async t => {
  const store = fixture(t);
  const first = await store.call();
  assert.equal(first.headers['Cache-Control'], 'no-store');
  assert.equal(first.body.magnets.length, 10);
  const saved = await store.call(patch('a'));
  assert.equal(saved.status, 200);
  assert.equal(saved.body.revision, 1);
  store.restart();
  assert.deepEqual((await store.call()).body, saved.body);
});

test('simultaneous changes to different magnets merge, and a stale edit to the same magnet conflicts', async t => {
  const store = fixture(t);
  const results = await Promise.all([store.call(patch('a')), store.call(patch('d', .7))]);
  assert.deepEqual(results.map(result => result.status), [200, 200]);
  const state = (await store.call()).body;
  assert.equal(state.magnets.find(m => m.id === 'a').x, .4);
  assert.equal(state.magnets.find(m => m.id === 'd').x, .7);
  const stale = await store.call(patch('a', .9));
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body, state);
  assert.equal((await store.call(patch('a', .8, .2, state.magnets.find(m => m.id === 'a').revision))).status, 200);
});

test('invalid letters, coordinates, rotations, revisions and foreign writes leave the board intact', async t => {
  const store = fixture(t);
  for (const body of [patch('z'), patch('a', -.1), patch('a', 1.1), patch('a', '0.5'),
    patch('a', null), patch('a', .5, 2), patch('a', .5, .2, -1),
    { ...patch('a'), rotation: 19 }, { ...patch('a'), expectedRevision: .5 }, null, []]) {
    assert.equal((await store.call(body)).status, 422);
  }
  assert.equal((await store.call('{bad json')).status, 400);
  assert.equal((await store.call('x'.repeat(1025))).status, 413);
  assert.equal((await store.call(patch('a'), { headers: { origin: 'https://other.example' } })).status, 403);
  assert.equal((await store.call(patch('a'), { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await store.call(undefined, { method: 'DELETE' })).status, 405);
  assert.deepEqual((await store.call()).body, initialState());
});

test('Hostinger SQL seed matches the shared SVG letter layout', () => {
  const source = fs.readFileSync(path.join(__dirname, '../api/fridge/schema.sql'), 'utf8');
  const rows = [...source.matchAll(/\('([a-z0-9-]+)', ([\d.]+), ([\d.]+), (-?\d+), (\d+)\)/g)]
    .map(([, id, x, y, rotation, z]) => ({ id, x: +x, y: +y, rotation: +rotation, z: +z, revision: 0 }));
  assert.deepEqual(rows, initialState().magnets);
});

test('a replaced alphabet does not restore obsolete magnets from an old saved board', async t => {
  const store = fixture(t);
  store.seed({ version: 1, revision: 50, magnets: [{ id: 'o-1', x: .5, y: .5, rotation: 0, z: 0, revision: 50 }] });
  assert.deepEqual((await store.call()).body, initialState());
  assert.equal((await store.call(patch('a'))).status, 200);
  store.restart();
  assert.equal((await store.call()).body.version, 2);
  assert.equal((await store.call()).body.magnets.length, 10);
});

test('the ten physical magnets can spell the designer vocabulary, without missing or repeated letters', () => {
  const layout = require('../components/fridge-magnets/fridge-layout.json');
  for (const word of ['design', 'idea', 'make', 'image', 'made', 'ink', 'edit', 'team', 'time', 'media', 'kind', 'mind']) {
    const remaining = layout.magnets.map(magnet => magnet.letter);
    for (const letter of word) {
      const index = remaining.indexOf(letter);
      assert.notEqual(index, -1, word + ': missing ' + letter);
      remaining.splice(index, 1);
    }
  }
});
