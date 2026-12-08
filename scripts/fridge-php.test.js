const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { initialState } = require('./fridge-store');

const php = spawnSync('php', ['--version'], { encoding: 'utf8' });
if (php.status !== 0) throw Error('PHP CLI is required for fridge:php:test (CI installs php-cli).');
const patch = (id, x = .4, expectedRevision = 0) => ({ id, x, y: .2, rotation: -7, expectedRevision });

async function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fridge-php-'));
  const storage = path.join(directory, 'api/fridge/storage');
  for (const file of ['api/fridge.php', 'api/fridge/file-store.php', 'components/fridge-magnets/fridge-layout.json']) {
    fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', file), path.join(directory, file));
  }
  let child, url, logs = '';
  async function stop() {
    if (!child) return;
    const active = child; child = null;
    if (active.exitCode !== null) return;
    const exited = new Promise(resolve => active.once('exit', resolve));
    try { process.kill(-active.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    await exited;
  }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
  async function start() {
    const socket = net.createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    url = `http://127.0.0.1:${port}/api/fridge.php`;
    child = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', directory], {
      detached: true, env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' }, stdio: ['ignore', 'ignore', 'pipe']
    });
    child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-4000); });
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if ((await fetch(url)).status === 200) return; } catch { /* Wait for the loopback socket. */ }
      if (child.exitCode !== null) break;
      await delay(25);
    }
    throw Error('PHP test server did not start: ' + logs);
  }
  await start();
  return {
    storage,
    async restart() { await stop(); await start(); },
    async call(body, options = {}) {
      const method = options.method || (body === undefined ? 'GET' : 'POST');
      const response = await fetch(url + (options.query || ''), { method,
        headers: { 'Content-Type': 'application/json', ...options.headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
      return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() };
    }
  };
}

test('production PHP file storage preserves the shared board across processes and languages', async t => {
  const store = await fixture(t);
  const first = await store.call();
  assert.equal(first.status, 200);
  assert.equal(first.cache, 'no-store');
  assert.deepEqual(first.body, initialState());
  const saved = await store.call(patch('a'));
  assert.equal(saved.status, 200);
  assert.equal(saved.body.revision, 1);
  await store.restart();
  assert.deepEqual((await store.call(undefined, { query: '?lang=ru' })).body, saved.body);
  assert.deepEqual((await store.call(undefined, { query: '?lang=en' })).body, saved.body);
});

test('real PHP workers merge simultaneous magnets and reject a stale competing edit', async t => {
  const store = await fixture(t);
  const results = await Promise.all(initialState().magnets.map((item, index) => store.call(patch(item.id, index / 10))));
  assert.ok(results.every(result => result.status === 200));
  const saved = (await store.call()).body;
  assert.equal(saved.revision, 10);
  saved.magnets.forEach((item, index) => assert.equal(item.x, index / 10));
  const revision = saved.magnets.find(item => item.id === 'a').revision;
  const competitors = await Promise.all([store.call(patch('a', .8, revision)), store.call(patch('a', .9, revision))]);
  assert.deepEqual(competitors.map(result => result.status).sort(), [200, 409]);
  assert.deepEqual(competitors[0].body, competitors[1].body);
  assert.equal((await store.call()).body.revision, 11);
  assert.deepEqual(fs.readdirSync(store.storage).sort(), ['state.json', 'state.lock']);
  assert.equal(fs.statSync(path.join(store.storage, 'state.json')).mode & 0o077, 0);
});

test('PHP rejects invalid writes, preserves damaged data, and never forks a configured database into file storage', async t => {
  const store = await fixture(t);
  for (const body of [patch('z'), patch('a', -.1), patch('a', 1.1), patch('a', '0.5'),
    patch('a', null), patch('a', .5, -1), { ...patch('a'), rotation: 19 },
    { ...patch('a'), y: 2 }, { ...patch('a'), expectedRevision: .5 }, null, []]) {
    assert.equal((await store.call(body)).status, 422);
  }
  assert.equal((await store.call('{bad json')).status, 400);
  assert.equal((await store.call('x'.repeat(1025))).status, 413);
  assert.equal((await store.call(patch('a'), { headers: { Origin: 'https://other.example' } })).status, 403);
  assert.equal((await store.call(patch('a'), { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await store.call(undefined, { method: 'DELETE' })).status, 405);
  assert.deepEqual((await store.call()).body, initialState());
  const saved = await store.call(patch('a'));
  const file = path.join(store.storage, 'state.json');
  fs.writeFileSync(file, '{damaged');
  assert.equal((await store.call()).status, 503);
  assert.equal(fs.readFileSync(file, 'utf8'), '{damaged');
  fs.writeFileSync(file, JSON.stringify(saved.body));
  const config = path.join(store.storage, '..', 'config.php');
  fs.writeFileSync(config, "<?php return ['dsn' => 'unavailable-driver:', 'user' => '', 'password' => ''];");
  assert.equal((await store.call(patch('d'))).status, 503);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), saved.body);
  fs.unlinkSync(config);
  fs.writeFileSync(file, JSON.stringify({ version: 1, revision: 50, magnets: [] }));
  assert.deepEqual((await store.call()).body, initialState());
  assert.equal((await store.call(patch('a'))).status, 200);
});
