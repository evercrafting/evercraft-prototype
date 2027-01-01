const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const app = readFileSync('app.js', 'utf8');

test('desktop primary backdrop selects >=1290w at 1x and 1674w at 2x so 1120px banners never upscale 888w', () => {
  assert.match(app, /const primaryBannerSizes="\(min-width:1120px\) 1120px, 100vw";/);
  const start = app.indexOf('function primaryRendition(route){');
  const end = app.indexOf('function stagePrimaryBanner', start);
  assert(start >= 0 && end > start, 'primaryRendition function must exist');
  const fnSource = app.slice(start, end);

  const pick = (width, dpr, route = 'home') =>
    runInNewContext(fnSource + '\nprimaryRendition', {
      surfaceArtWarmWidth: width,
      devicePixelRatio: dpr,
    })(route);

  assert.equal(pick(1280, 1, 'home'), 1290);
  assert.equal(pick(1440, 1, 'decks'), 1290);
  assert.equal(pick(1120, 1, 'tools'), 1290);
  assert.equal(pick(1280, 2, 'home'), 1674);
  assert.equal(pick(1440, 2, 'commanders'), 1674);
  assert.equal(pick(900, 1, 'home'), 1290);
  assert.equal(pick(390, 3, 'home'), 1290);
  assert.equal(pick(1440, 1, 'explore'), 888);
  assert.equal(pick(1440, 2, 'explore'), 1290);
});

test('startup artwork preload uses the same responsive sizes as the rendered primary backdrop', () => {
  const index = readFileSync('index.html', 'utf8');
  const sizes = app.match(/const primaryBannerSizes="([^"]+)";/)[1];
  const preload = index.match(/link\.imageSizes="([^"]+)";/s);
  assert.ok(preload, 'startup artwork preload sizes exist');
  assert.equal(preload[1], sizes);
});
