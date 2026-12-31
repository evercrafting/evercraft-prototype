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
    let bakedPng = false;
    // Use Scryfall's rendition dimensions. Each printing and rendition has a
    // distinct color so the displayed bitmap proves which image was loaded.
    const generator = await browser.newPage();
    const encoded = await generator.evaluate(() => {
      const result = {};
      const tiers = { small: [146, 204], normal: [488, 680], large: [672, 936], png: [745, 1040] };
      const colors = {
        original: { small: "#203040", normal: "#304860", large: "#386048", png: "#604838" },
        promo: { small: "#402030", normal: "#603048", large: "#484860", png: "#584080" }
      };
      for (const printing of Object.keys(colors)) for (const [tier, [w, h]] of Object.entries(tiers)) {
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        const paint = baked => {
          ctx.clearRect(0, 0, w, h);
          if (baked) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); }
          ctx.fillStyle = colors[printing][tier];
          ctx.beginPath(); ctx.roundRect(0, 0, w, h, w * 0.06); ctx.fill();
          ctx.fillStyle = "#d0c0a0"; ctx.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.4);
          return canvas.toDataURL("image/png").split(",")[1];
        };
        result[printing + "/" + tier] = paint(tier !== "png");
        if (tier === "png") result[printing + "/png/baked"] = paint(true);
      }
      return result;
    });
    await generator.close();
    const keyFor = (card, tier) => (card.id === promoId ? "promo/" : "original/") + tier +
      (bakedPng && tier === "png" ? "/baked" : "");
    await context.route(url => url.origin !== base.origin, async route => {
      const url = new URL(route.request().url());
      if (url.hostname === "cards.scryfall.io") {
        images.push(url.pathname);
        if (failPng && url.pathname.startsWith("/png/") && url.pathname.includes(original.id)) return route.abort();
        const card = [original, promo].find(item => url.pathname.includes("/" + item.id + "."));
        const tier = url.pathname.split("/")[1];
        if (card && ["small", "normal", "large", "png"].includes(tier))
          return route.fulfill({ body: Buffer.from(encoded[keyFor(card, tier)], "base64"), contentType: "image/png",
            headers: { "Access-Control-Allow-Origin": "*" } });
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
    async function assertArtwork(card, tier, width, height) {
      const expected = card.image_uris[tier];
      const derived = tier !== "png" || bakedPng;
      await page.waitForFunction(({ expected, derived, width }) => {
        const image = document.querySelector(".lb-img");
        return image?.complete && image.naturalWidth === width && (derived ?
          image.dataset.ecCornerSafe === "safe" :
          image.dataset.ecCornerSafe === "original" && image.getAttribute("src") === expected);
      }, { expected, derived, width });
      assert(images.includes(new URL(expected).pathname), "the exact printing and rendition must be requested: " + expected);
      if (!derived) assert.equal(await artwork.getAttribute("src"), expected);
      else assert.match(await artwork.getAttribute("src"), /^blob:/);
      const key = keyFor(card, tier);
      const result = await artwork.evaluate(async (image, { encoded, key }) => {
        await image.decode();
        const load = async data => {
          const img = new Image(); img.src = "data:image/png;base64," + data; await img.decode(); return img;
        };
        const pixels = img => {
          const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0); return ctx.getImageData(0, 0, c.width, c.height).data;
        };
        const w = image.naturalWidth, h = image.naturalHeight;
        const displayed = new Image();
        displayed.crossOrigin = "anonymous";
        displayed.src = image.currentSrc || image.src;
        await displayed.decode();
        const actual = pixels(displayed);
        const reference = await load(encoded[key]);
        const wanted = pixels(reference);
        let changed = 0;
        const r = w * 0.046 + 2;
        if (reference.naturalWidth === w && reference.naturalHeight === h) {
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if ((x < r || x >= w - r) && (y < r || y >= h - r)) continue;
            const i = (y * w + x) * 4;
            for (let k = 0; k < 4; k++) if (actual[i + k] !== wanted[i + k]) { changed++; break; }
          }
        } else changed = -1;
        const matching = [];
        const center = (Math.floor(h * 0.75) * w + Math.floor(w / 2)) * 4;
        for (const [candidate, data] of Object.entries(encoded)) {
          const img = await load(data);
          const c = document.createElement("canvas"); c.width = 1; c.height = 1;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight * 0.75), 1, 1, 0, 0, 1, 1);
          const px = ctx.getImageData(0, 0, 1, 1).data;
          if ([0, 1, 2, 3].every(k => px[k] === actual[center + k])) matching.push(candidate);
        }
        return { alt: image.alt, dialog: image.closest(".lb")?.getAttribute("aria-label"), w, h, changed, matching,
          corners: [0, w - 1, (h - 1) * w, h * w - 1].map(i => actual[i * 4 + 3]) };
      }, { encoded, key });
      assert.equal(result.alt, "Sol Ring");
      assert.equal(result.dialog, "Enlarged card: Sol Ring");
      assert.equal(result.w, width);
      assert.equal(result.h, height);
      assert.equal(result.changed, 0, "every interior pixel must match the exact printing and rendition");
      assert(result.matching.includes(key));
      assert.deepEqual(result.matching.filter(candidate => candidate.replace("/baked", "") !== key.replace("/baked", "")), []);
      assert.deepEqual(result.corners, [0, 0, 0, 0]);
    }
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    let pointerId = 0;
    let selectionBeforeHold;
    async function hold(row, movement = false) {
      const image = row.locator("img");
      await image.scrollIntoViewIfNeeded();
      // The directory can replace its initial printing strip with fetched data.
      // Wait on the current image before starting a single hold gesture.
      const handle = await row.elementHandle();
      await page.waitForFunction(el => {
        const strip = el.isConnected ? el :
          document.querySelector(el.dataset.cdp ? '#cdstrip [data-cdp="' + el.dataset.cdp + '"]' :
            '#pkgrid [data-pid="' + el.dataset.pid + '"]');
        const img = strip?.querySelector("img");
        return img && img.getAttribute("src") && img.complete && img.naturalWidth > 0;
      }, handle);
      await handle.dispose();
      await image.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const box = await image.boundingBox();
      selectionBeforeHold = await row.getAttribute("aria-pressed");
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
    await assertArtwork(promo, "png", 745, 1040);
    await close();
    assert.equal(await promoRow.getAttribute("aria-pressed"), wasSelected);
    await promoRow.tap();
    assert.equal(await promoRow.getAttribute("aria-pressed"), "true");
    failPng = true;
    await hold(baseRow);
    await assertArtwork(original, "large", 672, 936);
    await close();

    await page.goto(base.href + "#/tools/scan");
    await page.reload();
    await page.getByPlaceholder("Search a card name").fill("Sol Ring");
    await page.getByRole("button", { name: /^Sol Ring/ }).first().click();
    const strip = page.locator('#cdstrip [data-cdp="' + promoId + '"]');
    await hold(strip);
    assert(["true", "false"].includes(selectionBeforeHold), "the directory printing must expose its selection before holding");
    await assertArtwork(promo, "png", 745, 1040);
    await close();
    assert.equal(await strip.getAttribute("aria-pressed"), selectionBeforeHold);
    bakedPng = true;
    await page.goto(base.href + "#/tools/scan");
    await page.reload();
    await page.getByPlaceholder("Search a card name").fill("Sol Ring");
    await page.getByRole("button", { name: /^Sol Ring/ }).first().click();
    await hold(strip);
    await assertArtwork(promo, "png", 745, 1040);
    await close();
    assert.equal(await strip.getAttribute("aria-pressed"), selectionBeforeHold);
    console.log("Exact full-resolution printing holds, touch movement, and ordinary selection passed.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
