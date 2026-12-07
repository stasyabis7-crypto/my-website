#!/usr/bin/env node
const path = require('node:path');
const { createDevServer } = require('./dev-server');
const { prepareImages, watchImages } = require('./prepare-images');
try { prepareImages(); } catch (error) { console.error(error.message); process.exit(1); }
const watcher = watchImages();
const { prepareLanguageAssets } = require('./prepare-language-assets');
prepareLanguageAssets();
// Reuse the existing PNG importer; this watcher only refreshes locale slots.
const languageWatcher = require('chokidar').watch(['projects', 'pages', 'about', 'components/site-brand'], { ignoreInitial: true });
let languageTimer;
languageWatcher.on('all', (_event, file) => {
  if (!/\.(?:webp|gif|svg|jpe?g|mp4|webm|html|js)$/.test(file)) return;
  clearTimeout(languageTimer);
  languageTimer = setTimeout(() => { try { prepareLanguageAssets(); } catch (error) { console.error(error.message); } }, 300);
});
const server = createDevServer(path.resolve(__dirname, '..'), process.env.FRIDGE_STATE_FILE);
server.listen(Number(process.env.PORT || 8000), '127.0.0.1', () => {
  console.log('Site and shared fridge: http://127.0.0.1:' + server.address().port + '/');
});
async function close() {
  server.close(); clearTimeout(languageTimer);
  await languageWatcher.close(); await watcher.close();
}
server.on('error', async error => { console.error(error.message); await close(); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, close);
