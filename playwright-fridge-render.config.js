const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './scripts/browser',
  testMatch: 'fridge-render.spec.js',
  outputDir: '.artifacts/fridge-render/results',
  timeout: 30000,
  workers: 1,
  reporter: [['list']],
  use: { headless: true, screenshot: 'only-on-failure' },
  projects: [
    { name: 'chrome-desktop', use: { browserName: 'chromium', channel: process.env.PLAYWRIGHT_CHANNEL,
      viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 } },
    { name: 'chrome-phone', use: { browserName: 'chromium', channel: process.env.PLAYWRIGHT_CHANNEL,
      viewport: { width: 393, height: 851 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
    { name: 'webkit-desktop', use: { browserName: 'webkit', viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 } },
    { name: 'webkit-phone', use: { browserName: 'webkit', viewport: { width: 393, height: 851 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
  ],
});
