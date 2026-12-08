'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createFridgeHandler } = require('./fridge-store');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };

function createDevServer(root, stateFile = path.join(root, '.artifacts/fridge/state.json')) {
  const fridge = createFridgeHandler(stateFile);
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/api/fridge.php') return fridge(request, response);
    let relative;
    try { relative = decodeURIComponent(url.pathname).replace(/^\/+/, ''); }
    catch { response.writeHead(400); return response.end(); }
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep) && file !== root ||
      relative.split(/[\\/]/).some(part => part.startsWith('.') || part === 'node_modules') ||
      /^api[\\/]fridge(?:[\\/]|$)/i.test(relative) ||
      /\.php$/i.test(file)) { response.writeHead(403); return response.end(); }
    try {
      let target = file;
      let stat = await fs.promises.stat(target);
      if (stat.isDirectory()) {
        if (!url.pathname.endsWith('/')) {
          response.writeHead(301, { Location: url.pathname + '/' + url.search }); return response.end();
        }
        target = path.join(target, 'index.html');
        stat = await fs.promises.stat(target);
      }
      if (!stat.isFile()) throw Error('Not a file');
      const headers = { 'Content-Type': types[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); return response.end(); }
      const range = request.headers.range && request.headers.range.match(/^bytes=(\d+)-(\d*)$/);
      let start = 0, end = stat.size - 1, status = 200;
      if (range) {
        start = Number(range[1]); end = range[2] ? Math.min(Number(range[2]), end) : end;
        if (start > end || start >= stat.size) { response.writeHead(416); return response.end(); }
        headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`; status = 206;
      }
      headers['Content-Length'] = Math.max(0, end - start + 1);
      response.writeHead(status, headers);
      if (request.method === 'HEAD' || !stat.size) return response.end();
      const stream = fs.createReadStream(target, { start, end });
      stream.on('error', () => response.destroy());
      response.on('close', () => stream.destroy());
      stream.pipe(response);
    } catch { response.writeHead(404); response.end('Not found'); }
  });
}
module.exports = { createDevServer };
