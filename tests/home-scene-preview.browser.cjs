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
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      await page.goto(base + "?home-motion=0#/home");
      const photo = page.locator(".home-masthead-art");
      const scene = page.locator(".home-scene-motion");
      await photo.evaluate(image => image.decode());
      assert.equal(await scene.count(), 0, "the still view disables the animation");

      await page.goto(base + "#/home");
      await photo.evaluate(image => image.decode());
      if (reducedMotion === "reduce") {
        assert.equal(await scene.count(), 0);
      } else {
        await scene.waitFor();
        const bounds = await photo.boundingBox();
        const source = await photo.getAttribute("src");
        const flock = scene.locator(".home-scene-flock");
        const birdCount = await flock.locator("i").count();
        const startingPosition = await flock.evaluate(el => el.style.getPropertyValue("--flock-left"));
        assert.ok(birdCount >= 3 && birdCount <= 5);
        assert.deepEqual(await scene.locator(":scope > div").evaluateAll(elements =>
          elements.map(el => el.className)), ["home-scene-clouds", "home-scene-cape", "home-scene-flock"]);
        for (const layer of [".home-scene-clouds", ".home-scene-cape", ".home-scene-flock"]) {
          assert.equal(await scene.locator(layer).evaluate(el => el.getAnimations({ subtree: true })
            .filter(animation => !animation.animationName.endsWith("wings")).length), 1);
        }
        assert.equal(await photo.evaluate(el => getComputedStyle(el).transform), "none");
        await page.waitForFunction(() => {
          const flock = document.querySelector(".home-scene-flock");
          return Number(getComputedStyle(flock).opacity) > 0.65;
        });
        await scene.waitFor({ state: "detached", timeout: 6000 });
        assert.deepEqual(await photo.boundingBox(), bounds);
        assert.equal(await photo.getAttribute("src"), source);
        await page.getByRole("link", { name: "Decks", exact: true }).tap();
        await scene.waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Home", exact: true }).tap();
        await scene.waitFor();
        assert.notEqual(await flock.evaluate(el => el.style.getPropertyValue("--flock-left")), startingPosition);
      }
      await context.close();
    }
    console.log("Home motion preview, return to still, tab replay and reduced motion passed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
