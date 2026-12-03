const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8343/";
  const card = "thousand-moons-smithy-barracks-of-the-thousand";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.addInitScript(() => {
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      const animate = Element.prototype.animate;
      window.faceTransitions = [];
      Element.prototype.animate = function (frames, options) {
        if (frames[0]?.rotate) window.faceTransitions.push(frames[0].rotate);
        return animate.call(this, frames, options);
      };
    });
    let releaseArt;
    let reverseRequested = false;
    const reverseGate = new Promise(resolve => { releaseArt = resolve; });
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname.includes(card + "-back")) {
        reverseRequested = true;
        await reverseGate;
      }
      return route.continue();
    });
    const page = await context.newPage();
    await page.goto(base + "#/list/gandalf/c/" + card, { waitUntil: "domcontentloaded" });
    const viewer = page.getByRole("dialog", { name: "Card viewer" });
    const image = viewer.locator(".slot:not(.side) .hi");
    const backButton = viewer.getByRole("button", { name: "Flip card to back face" });
    await page.waitForFunction(() => document.querySelector(".viewer .slot:not(.side) .hi.on")?.naturalWidth > 0);
    await backButton.waitFor();
    assert.ok(reverseRequested, "reverse request begins before a flip tap");
    await backButton.tap();
    assert.equal(await backButton.getAttribute("aria-busy"), "true");
    assert.ok(await image.evaluate(el => el.naturalWidth && !el.src.includes("-back")));
    assert.deepEqual(await page.evaluate(() => window.faceTransitions), []);
    releaseArt();
    const frontButton = viewer.getByRole("button", { name: "Flip card to front face" });
    await frontButton.waitFor();
    await page.waitForFunction(() => !document.querySelector(".v-face[aria-busy]"));
    assert.match(await image.getAttribute("src"), /-back-lg/);
    assert.deepEqual(await page.evaluate(() => window.faceTransitions), ["y 0deg", "y 90deg"]);
    await viewer.locator(".slot:not(.side) .slide").tap();
    const enlarged = page.getByRole("dialog", { name: /Enlarged card.*Thousand Moons/ });
    await enlarged.waitFor();
    await enlarged.getByRole("button", { name: "Flip card to front face" }).tap();
    await enlarged.getByRole("button", { name: "Flip card to back face" }).waitFor();
    await page.waitForFunction(() => !document.querySelector(".lb-flip[aria-busy]"));
    assert.match(await enlarged.locator(".lb-img").getAttribute("src"), /smithy-barracks-of-the-thousand-lg/);
    assert.equal(await page.evaluate(() => window.faceTransitions.length), 4);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enlarged.getByRole("button", { name: "Flip card to back face" }).tap();
    await enlarged.getByRole("button", { name: "Flip card to front face" }).waitFor();
    assert.equal(await page.evaluate(() => window.faceTransitions.length), 4);
    await enlarged.getByRole("button", { name: "Close enlarged card" }).tap();
    await enlarged.waitFor({ state: "detached" });
    await frontButton.tap();
    await backButton.waitFor();
    assert.match(await image.getAttribute("src"), /smithy-barracks-of-the-thousand-lg/);
    console.log("Smithy reverse preloaded, front stayed visible on delay, both viewers turned, and Reduce Motion skipped animation.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
