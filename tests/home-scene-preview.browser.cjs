const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8336/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const [device, reducedMotion] of [["iPhone 13", "no-preference"], ["Pixel 7", "no-preference"], ["iPhone 13", "reduce"]]) {
      const context = await browser.newContext({ ...devices[device], reducedMotion, serviceWorkers: "block" });
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      await context.addInitScript(() => {
        // The installed account bootstrap is bound to the live Pages origin.
        window.EvercraftAccount = { localAccess: () => true };
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      await page.goto(base + "?home-motion=0#/home");
      const photo = page.locator(".home-masthead-art");
      const scene = page.locator(".home-sky-motion");
      await photo.evaluate(image => image.decode());
      assert.equal(await scene.count(), 0, "the still view disables motion");

      await page.goto(base + "#/home");
      await photo.evaluate(image => image.decode());
      assert.equal(await photo.evaluate(image => image.naturalWidth), 1672);
      assert.equal(await photo.getAttribute("src"), "img/home-citadel.webp");
      assert.equal(await page.locator(".home-masthead video").count(), 0);
      if (reducedMotion === "reduce") {
        assert.equal(await scene.isVisible(), false);
        assert.equal(await scene.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
      } else {
        await scene.waitFor();
        const bounds = await photo.boundingBox();
        const decks = page.getByRole("link", { name: "Decks", exact: true });
        const home = page.getByRole("link", { name: "Home", exact: true });
        const snapshot = () => scene.evaluate(el => ({
          now: performance.now(),
          phase: parseFloat(el.style.getPropertyValue("--sky-phase")),
          drift: getComputedStyle(el.querySelector(".home-scene-clouds")).transform,
          flight: getComputedStyle(el.querySelector(".home-scene-flock")).transform
        }));
        assert.equal(await scene.locator(".home-scene-flock i").count(), 5);
        const start = await snapshot();
        await page.waitForFunction(first => {
          const cloud = document.querySelector(".home-scene-clouds");
          const flock = document.querySelector(".home-scene-flock");
          return getComputedStyle(cloud).transform !== first.drift
            && getComputedStyle(flock).transform !== first.flight;
        }, start);
        for (let visit = 0; visit < 3; visit++) {
          await decks.tap();
          await scene.waitFor({ state: "detached" });
          await home.tap();
          await scene.waitFor();
          const returned = await snapshot();
          assert.ok(returned.phase > start.phase);
          assert.ok(Math.abs((returned.phase - start.phase) - (returned.now - start.now)) < 150);
          assert.equal(await page.locator(".hello[data-home-intro]").count(), 0);
          assert.deepEqual(await photo.boundingBox(), bounds);
        }
        await page.waitForFunction(() => {
          const sky = document.querySelector(".home-sky-motion");
          return [...sky.children].every(layer => Number(getComputedStyle(layer).opacity) === 0);
        });
        await decks.tap();
        await scene.waitFor({ state: "detached" });
        await home.tap();
        await scene.waitFor();
        assert.ok((await snapshot()).phase < 150);

      }
      await context.close();
    }
    console.log("Original Home still, cloud and bird motion, continuous tab returns and Reduce Motion passed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
