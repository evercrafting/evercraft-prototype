// Verify primary backdrop artwork never upscales 888w art on 1120px desktop surfaces.
const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || 'playwright');
const { serveHomeScreen, useLocalLibrary } = require('../support/local-home-screen.cjs');

const wk = process.env.EVERCRAFT_QA_ENGINE === 'webkit';

(async () => {
  const server = await serveHomeScreen(() => process.cwd());
  const browser = await (wk
    ? webkit.launch()
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ['--no-sandbox'] }));
  try {
    const desktopCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    try {
      await useLocalLibrary(desktopCtx, 'Desktop Backdrop QA');
      const page = await desktopCtx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      for (const route of ['#/', '#/decks', '#/tools']) {
        await page.goto(server.base + route, { waitUntil: 'load' });
        const img = page.locator('img.primary-artwork-image').first();
        await img.waitFor({ state: 'visible', timeout: 10000 });
        await page.waitForFunction(() => {
          const el = document.querySelector('img.primary-artwork-image');
          return !!el && el.complete && el.naturalWidth > 0;
        }, { timeout: 10000 });
        const metrics = await img.evaluate(el => ({
          src: el.currentSrc || el.getAttribute('src') || '',
          naturalWidth: el.naturalWidth,
          renderedWidth: Math.round(el.getBoundingClientRect().width),
        }));
        assert.ok(
          metrics.naturalWidth >= metrics.renderedWidth,
          `${route} desktop backdrop upscaled: naturalWidth=${metrics.naturalWidth} < renderedWidth=${metrics.renderedWidth} (${metrics.src})`
        );
        assert.ok(
          metrics.naturalWidth >= 1290,
          `${route} desktop backdrop used low-res rendition: naturalWidth=${metrics.naturalWidth} (${metrics.src})`
        );
      }
      assert.deepEqual(errors, [], 'Unexpected page errors on desktop backdrop check');
    } finally {
      await desktopCtx.close();
    }

    const mobileCtx = await browser.newContext({
      ...devices[wk ? 'iPhone 13' : 'Pixel 7'],
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    try {
      await useLocalLibrary(mobileCtx, 'Mobile Backdrop QA');
      const page = await mobileCtx.newPage();
      await page.goto(server.base + '#/', { waitUntil: 'load' });
      const img = page.locator('img.primary-artwork-image').first();
      await img.waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForFunction(() => {
        const el = document.querySelector('img.primary-artwork-image');
        return !!el && el.complete && el.naturalWidth > 0;
      }, { timeout: 10000 });
      const m = await img.evaluate(el => ({
        naturalWidth: el.naturalWidth,
        renderedWidth: Math.round(el.getBoundingClientRect().width),
      }));
      assert.ok(m.naturalWidth >= m.renderedWidth, `mobile backdrop upscaled: ${m.naturalWidth} < ${m.renderedWidth}`);
    } finally {
      await mobileCtx.close();
    }

    console.log((wk ? 'webkit' : 'chromium') + ' desktop & mobile backdrop resolution PASS');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
