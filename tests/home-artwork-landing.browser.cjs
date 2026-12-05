const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8336/";
  const browser = await chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    for (const device of ["iPhone 13", "Pixel 7"]) {
      const context = await browser.newContext({ ...devices[device], serviceWorkers: "block" });
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      await context.addInitScript(() => {
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      await page.goto(base + "?home-motion=2#/home");
      const photo = page.locator(".home-masthead-art");
      const canvas = page.locator(".home-artwork-landing");
      await canvas.waitFor();
      const bounds = await photo.boundingBox();
      const canvasBounds = await canvas.boundingBox();
      for (const field of ["x", "y", "width", "height"]) {
        assert.ok(Math.abs(canvasBounds[field] - bounds[field]) < 2, "motion stays aligned with the original artwork");
      }
      const readFrame = async () => {
        const screenshot = await canvas.screenshot();
        assert.ok(screenshot.length > 10000, "the canvas shows the painted scene");
        return createHash("sha256").update(screenshot).digest("hex");
      };
      const early = await readFrame();
      await page.waitForTimeout(700);
      assert.notEqual(await readFrame(), early, "the already-painted artwork visibly changes");
      if (process.env.EVERCRAFT_LANDING_SCREENSHOT && device === "iPhone 13") {
        await page.locator(".home-masthead").screenshot({ path: process.env.EVERCRAFT_LANDING_SCREENSHOT });
      }
      await canvas.waitFor({ state: "detached", timeout: 10000 });
      assert.deepEqual(await photo.boundingBox(), bounds);
      assert.equal(await photo.getAttribute("src"), "img/home-citadel.webp");
      await page.getByRole("link", { name: "Decks", exact: true }).tap();
      await page.getByRole("link", { name: "Home", exact: true }).tap();
      await canvas.waitFor();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await canvas.waitFor({ state: "detached" });

      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(base + "#/home");
      await page.locator(".home-scene-motion").waitFor();
      assert.equal(await canvas.count(), 0, "the regular Home keeps the earlier version");
      await context.close();
    }
    console.log("Home artwork landing passed on iPhone and Pixel viewports.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
