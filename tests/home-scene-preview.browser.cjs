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
      const scene = page.locator(".home-scene-video");
      await photo.evaluate(image => image.decode());
      assert.equal(await scene.count(), 0, "the still view disables the animation");

      await page.goto(base + "#/home");
      await photo.evaluate(image => image.decode());
      if (reducedMotion === "reduce") {
        assert.equal(await scene.count(), 0);
      } else {
        await page.locator(".home-scene-video.is-playing").waitFor();
        const bounds = await photo.boundingBox();
        const timeline = await scene.evaluate(video => ({
          muted: video.muted, inline: video.playsInline, loops: video.loop,
          source: new URL(video.currentSrc).pathname, duration: video.duration
        }));
        assert.deepEqual(timeline, {
          muted: true, inline: true, loops: false,
          source: new URL("img/home-citadel-motion.mp4",base).pathname, duration: 7.1
        });
        assert.deepEqual(await scene.boundingBox(), bounds);
        await scene.waitFor({ state: "detached", timeout: 9000 });
        assert.deepEqual(await photo.boundingBox(), bounds);
        assert.equal(await photo.evaluate(image => image.complete && image.naturalWidth), 1536);
        await page.getByRole("link", { name: "Decks", exact: true }).tap();
        await page.getByRole("link", { name: "Home", exact: true }).tap();
        await page.locator(".home-scene-video.is-playing").waitFor();
        await scene.evaluate(video => { window.homePreviewVideo = video; });
        await page.getByRole("link", { name: "Decks", exact: true }).tap();
        await scene.waitFor({ state: "detached" });
        assert.equal(await page.evaluate(() => window.homePreviewVideo.paused), true);

        await page.route("**/img/home-citadel-motion.mp4", route => route.abort());
        const failedVideo = page.waitForEvent("requestfailed", {
          predicate: request => request.url().endsWith("home-citadel-motion.mp4")
        });
        await page.getByRole("link", { name: "Home", exact: true }).tap();
        await failedVideo;
        await scene.waitFor({ state: "detached" });
        await photo.evaluate(image => image.decode());
        assert.deepEqual(await photo.boundingBox(), bounds);
      }
      await context.close();
    }
    console.log("Home video playback, still fallback, tab replay, cleanup and Reduce Motion passed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
