'use strict';
// Local counterpart of api/fridge.php. The public contract is identical; only
// the storage differs (one local file here, a MariaDB transaction on Hostinger).
const fs = require('node:fs');
const path = require('node:path');
const layout = require('../components/fridge-magnets/fridge-layout.json');

function initialState() {
  return { version: layout.version, revision: 0, magnets: layout.magnets.map((magnet, index) => ({
    id: magnet.id, x: magnet.x, y: magnet.y, rotation: magnet.rotation, z: index, revision: 0
  })) };
}

function validPatch(patch) {
  return patch && layout.magnets.some(magnet => magnet.id === patch.id) &&
    Number.isFinite(patch.x) && patch.x >= 0 && patch.x <= 1 &&
    Number.isFinite(patch.y) && patch.y >= 0 && patch.y <= 1 &&
    Number.isFinite(patch.rotation) && Math.abs(patch.rotation) <= 18 &&
    Number.isSafeInteger(patch.expectedRevision) && patch.expectedRevision >= 0;
}

function createFridgeHandler(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  function read() {
    if (!fs.existsSync(file)) return initialState();
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    // A changed physical alphabet starts a new board; a previous vocabulary
    // must not bring obsolete magnets back from a saved arrangement.
    return saved.version === layout.version ? saved : initialState();
  }
  function send(response, status, body) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff' });
    response.end(JSON.stringify(body));
  }
  return async function fridge(request, response) {
    try {
      if (request.method === 'GET') return send(response, 200, read());
      if (request.method !== 'POST') return send(response, 405, { error: 'method' });
      if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) return send(response, 415, { error: 'content-type' });
      if (request.headers.origin && new URL(request.headers.origin).host !== request.headers.host) return send(response, 403, { error: 'origin' });
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > 1024) return send(response, 413, { error: 'size' });
      }
      let patch;
      try { patch = JSON.parse(body); } catch { return send(response, 400, { error: 'json' }); }
      if (!validPatch(patch)) return send(response, 422, { error: 'patch' });
      // No await between read and atomic replace: local concurrent requests
      // cannot lose an update to a different magnet.
      const state = read();
      const magnet = state.magnets.find(item => item.id === patch.id);
      if (magnet.revision !== patch.expectedRevision) return send(response, 409, state);
      state.revision++;
      Object.assign(magnet, { x: patch.x, y: patch.y, rotation: patch.rotation,
        z: state.revision + layout.magnets.length, revision: state.revision });
      fs.writeFileSync(file + '.tmp', JSON.stringify(state));
      fs.renameSync(file + '.tmp', file);
      return send(response, 200, state);
    } catch (error) {
      console.error('Fridge storage:', error.message);
      if (!response.headersSent) send(response, 503, { error: 'unavailable' });
    }
  };
}
module.exports = { createFridgeHandler, initialState };
