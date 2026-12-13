const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const base = new URL(process.env.EVERCRAFT_TEST_URL);
const original = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const promoId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const promo = { ...original, id: promoId, set: "pfic", set_name: "Fallout Promo", promo: true,
  collector_number: "359p", border_color: "borderless", full_art: true,
  image_uris: Object.fromEntries(Object.entries(original.image_uris).map(([size, url]) =>
    [size, url.replace(original.id, promoId)])) };

async function main() {
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch() :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context);
    const images = [];
    let failPng = false;
    await context.route(url => url.origin !== base.origin, async route => {
      const url = new URL(route.request().url());
      if (url.hostname === "cards.scryfall.io") {
        images.push(url.pathname);
        if (failPng && url.pathname.startsWith("/png/") && url.pathname.includes(original.id)) return route.abort();
        return route.fulfill({ path: path.resolve(__dirname, url.pathname.startsWith("/small/") ?
          "../img/t/ghoulcaller-gisa.webp" : "../img/ghoulcaller-gisa-lg.webp"), contentType: "image/webp" });
      }
      if (url.hostname === "api.scryfall.com" && url.pathname.endsWith("/search"))
        return route.fulfill({ json: { data: [original, promo], has_more: false } });
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(base.href + "#/list/gandalf");
    await page.getByRole("button", { name: /^Sol Ring.*open card detail/i }).click();
    await page.locator("#vprintbtn").click();
    const promoRow = page.locator('#pkgrid [data-pid="' + promoId + '"]');
    const baseRow = page.locator('#pkgrid [data-pid="' + original.id + '"]');
    const artwork = page.locator(".lb-img");
    const close = async () => {
      await page.getByRole("button", { name: "Close enlarged card" }).click();
      await artwork.waitFor({ state: "detached" });
    };
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    let pointerId = 0;
    async function hold(row, movement = false) {
      const image = row.locator("img");
      await image.scrollIntoViewIfNeeded();
      const box = await image.boundingBox();
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
      const pointer = { pointerType: "touch", isPrimary: true, pointerId: ++pointerId, clientX: x, clientY: y };
      if (cdp) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        if (movement) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + 30 }] });
      } else {
        await image.dispatchEvent("pointerdown", pointer);
        if (movement) await image.dispatchEvent("pointermove", { ...pointer, clientY: y + 30 });
      }
      if (!movement) {
        try { await artwork.waitFor(); }
        finally {
          if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          else await image.dispatchEvent("pointerup", pointer);
        }
      } else {
        await page.waitForTimeout(550);
        if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
        else await image.dispatchEvent("pointercancel", pointer);
        assert.equal(await artwork.count(), 0);
      }
    }
    assert.equal(await promoRow.locator("img").getAttribute("src"), promo.image_uris.normal,
      "a three-column picker tile on high-density mobile needs the exact normal rendition, not the 146px thumbnail");
    assert(!images.some(url => url.includes(promoId) && url.startsWith("/png/")));
    const nativeCalloutBlocked = await promoRow.locator("img").evaluate(image =>
      !image.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    assert(nativeCalloutBlocked, "the browser must not enlarge the thumbnail");
    const wasSelected = await promoRow.getAttribute("aria-pressed");
    await hold(promoRow, true);
    assert(!images.some(url => url.includes(promoId) && url.startsWith("/png/")));
    await hold(promoRow);
    assert.equal(await artwork.getAttribute("src"), promo.image_uris.png);
    assert.equal(await artwork.evaluate(image => image.naturalWidth), 672);
    await close();
    assert.equal(await promoRow.getAttribute("aria-pressed"), wasSelected);
    await promoRow.tap();
    assert.equal(await promoRow.getAttribute("aria-pressed"), "true");
    failPng = true;
    await hold(baseRow);
    assert.equal(await artwork.getAttribute("src"), original.image_uris.large);
    await close();

    await page.goto(base.href + "#/tools/scan");
    await page.reload();
    await page.getByPlaceholder("Search a card name").fill("Sol Ring");
    await page.getByRole("button", { name: /^Sol Ring/ }).first().click();
    const strip = page.locator('#cdstrip [data-cdp="' + promoId + '"]');
    const stripSelection = await strip.getAttribute("aria-pressed");
    await hold(strip);
    assert.equal(await artwork.getAttribute("src"), promo.image_uris.png);
    await close();
    assert.equal(await strip.getAttribute("aria-pressed"), stripSelection);
    console.log("Exact full-resolution printing holds, touch movement, and ordinary selection passed.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
