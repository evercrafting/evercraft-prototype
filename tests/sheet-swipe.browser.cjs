const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const printing = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8272/";

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices[process.env.EVERCRAFT_SWIPE_DEVICE || "iPhone 13"], serviceWorkers: "block" });
    await context.addInitScript(() => {
      window.__EC5_LOCAL_DECK_MODE = true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
    });
    await context.route(url => url.origin !== new URL(base).origin, route => {
      const url = new URL(route.request().url());
      if (url.hostname === "cards.scryfall.io") {
        return route.fulfill({ path: path.resolve(__dirname, "../img/ghoulcaller-gisa-lg.webp"), contentType: "image/webp" });
      }
      if (url.hostname === "api.scryfall.com" && url.pathname === "/cards/search") {
        return route.fulfill({ json: { data: Array.from({ length: 16 }, (_, i) => ({
          ...printing, id: i ? "fixture-print-" + i : printing.id, collector_number: i ? String(i) : printing.collector_number,
          promo: i === 1, border_color: i === 2 ? "borderless" : "black", set: i === 3 ? "sld" : printing.set,
        })), has_more: false } });
      }
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.text().includes("Unable to preventDefault")) errors.push(message.text());
    });
    const cdp = await context.newCDPSession(page);
    async function drag(target, dx, dy, end = "touchEnd", inspect) {
      const box = await target.boundingBox();
      assert.ok(box);
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + Math.min(20, box.height / 2));
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 9; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * i / 9, y: y + dy * i / 9 }] });
      }
      if (inspect) await inspect();
      await cdp.send("Input.dispatchTouchEvent", { type: end, touchPoints: [] });
    }

    await page.goto(base + "#/list/gisa");
    const row = page.getByRole("button", { name: /^Sol Ring.*open card detail/i });
    await row.scrollIntoViewIfNeeded();
    const list = page.locator("#listmain");
    const listTop = await list.evaluate(el => el.scrollTop);
    await row.tap();
    const viewer = page.getByRole("dialog", { name: "Card viewer" });
    const originalPrinting = await viewer.locator("#vprint").innerText();
    const sheet = page.locator(".sheet.picker");
    const scroller = sheet.locator(".pk-list");
    const edition = sheet.locator('[data-pid="' + printing.id + '"]');
    const finish = sheet.getByRole("radio", { name: /^Non-foil/ }).first();
    const grip = sheet.locator(".grab");
    const head = sheet.locator(".pk-head h3");
    const open = async () => {
      await viewer.getByRole("button", { name: /Change printing/i }).tap();
      await edition.waitFor();
      await sheet.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
      await scroller.evaluate(el => el.scrollTop = 0);
    };
    const closed = async () => {
      await sheet.waitFor({ state: "detached" });
      await viewer.getByRole("heading", { name: "Sol Ring" }).waitFor();
      assert.equal(await viewer.locator("#vprint").innerText(), originalPrinting);
    };

    await open();
    await drag(edition, 0, 115);
    await closed();
    await open();
    await drag(finish, 0, 115);
    await closed();
    await open();
    await drag(head, 0, 18);
    await head.waitFor();
    await drag(head, 0, 130, "touchCancel");
    await head.waitFor();
    const returningTop = await sheet.evaluate(el => {
      const motion = el.getAnimations().find(animation => animation.transitionProperty === "transform");
      if (!motion) throw new Error("Expected the interrupted drag to ease back");
      motion.pause();
      motion.currentTime = 45;
      return el.getBoundingClientRect().top;
    });
    await drag(head, 0, 28, "touchCancel", async () => {
      const top = await sheet.evaluate(el => new Promise(resolve => requestAnimationFrame(() => resolve(el.getBoundingClientRect().top))));
      assert(top > returningTop + 12, "a new downward pull must continue from the sheet’s visible position");
    });
    await drag(head, 0, 130);
    await closed();
    await open();
    const filters = sheet.locator(".pk-filter");
    await drag(filters, -105, 0);
    await page.waitForFunction(() => document.querySelector(".pk-filter")?.scrollLeft > 0);
    await drag(edition, 0, -160);
    await page.waitForFunction(() => document.querySelector(".sheet.picker .pk-list")?.scrollTop > 40);
    await drag(grip, 0, 110);
    await closed();
    await open();
    await scroller.evaluate(el => el.scrollTop = 185);
    await drag(scroller, 0, 85);
    await head.waitFor();
    assert.ok(await scroller.evaluate(el => el.scrollTop < 185));
    await drag(head, 0, 110);
    await closed();
    await open();
    await sheet.getByRole("button", { name: "Cancel" }).tap();
    await closed();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open();
    assert.equal(await sheet.evaluate(el => getComputedStyle(el).animationName), "none",
      "opening a printing sheet must not slide with reduced motion");
    const stationaryTop = await sheet.evaluate(el => el.getBoundingClientRect().top);
    await drag(head, 0, 115, "touchCancel", async () => {
      const top = await sheet.evaluate(el => new Promise(resolve => requestAnimationFrame(() => resolve(el.getBoundingClientRect().top))));
      assert.equal(top, stationaryTop, "a reduced-motion drag must not translate the sheet");
    });
    await head.waitFor();
    await drag(head, 0, 115);
    await closed();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await viewer.getByRole("button", { name: "Close and return" }).tap();
    assert.equal(await list.evaluate(el => el.scrollTop), listTop);
    await page.goto(base + "#/home");
    await page.getByRole("button", { name: /^Notifications/ }).tap();
    const inbox = page.locator(".sheet").filter({ hasText: "Notifications" });
    await inbox.waitFor();
    await inbox.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    const inboxHeading = inbox.getByRole("heading", { name: "Notifications" });
    const frameSample = page.evaluate(() => new Promise(resolve => {
      const times = [];
      function sample(time) {
        times.push(time);
        if (times.length < 41) requestAnimationFrame(sample);
        else resolve(times.slice(1).map((value, index) => value - times[index]));
      }
      requestAnimationFrame(sample);
    }));
    await drag(inboxHeading, 0, 115, "touchCancel", async () => {
      await page.waitForFunction(() => {
        const panel = document.querySelector(".notification-sheet");
        return panel.dataset.nonCardMotion==="true" && getComputedStyle(panel.querySelector(".ec-noncard-sheet-contour")).borderTopLeftRadius==="24px" &&
          Math.abs(new DOMMatrixReadOnly(getComputedStyle(panel.querySelector(".ec-noncard-sheet-contour")).transform).m42-(parseFloat(getComputedStyle(panel.querySelector(".sheet-chrome")).paddingTop)||0))<.1 &&
          getComputedStyle(panel).clipPath==="none" && getComputedStyle(panel.previousElementSibling).backdropFilter==="none" &&
          Number(panel.previousElementSibling.style.opacity) < .5 &&
          getComputedStyle(panel.querySelector(".grab"), "::before").opacity === "1";
      });
    });
    await page.waitForFunction(() => {
      const panel = document.querySelector(".notification-sheet");
      return Math.abs(panel.getBoundingClientRect().top) < 1 &&
        getComputedStyle(panel.previousElementSibling).opacity === "1" &&
        getComputedStyle(panel.querySelector(".grab"), "::before").opacity === "1";
    });
    await drag(inboxHeading, 0, 115);
    await inbox.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains("notify-bell")), true);
    assert.deepEqual(errors, []);
    const frames = (await frameSample).sort((a, b) => a - b);
    const median = frames[Math.floor(frames.length / 2)];
    console.log(`Sheet drag, interruption, reduced motion, scroll, and focus passed. Browser frame callbacks: median ${median.toFixed(1)} ms, ${frames.filter(ms => ms > 25).length}/${frames.length} above 25 ms.`);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
