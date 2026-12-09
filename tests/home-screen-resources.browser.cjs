const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const baseline = process.env.EVERCRAFT_RESOURCE_BASELINE === "1";
const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(browser, profile) {
  const context = await browser.newContext({ ...devices[profile], serviceWorkers: "block" });
  await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
  await context.addInitScript(() => {
    window.__EC5_LOCAL_DECK_MODE = true;
    localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
    if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Resource QA" } });
    const stats = window.resourceStats = { frames: 0, draws: 0, scans: 0, greetingTimers: new Set(), synergyObservers: new Set() };
    const frame = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      const scoreCallback = callback.name === "frame" || String(callback).includes("setProgress(progress)");
      return frame.call(window, time => {
        if (scoreCallback) stats.frames++;
        callback(time);
      });
    };
    const query = Element.prototype.querySelectorAll;
    Element.prototype.querySelectorAll = function(selector) {
      if (this.id === "app" && selector === "img[data-src]") stats.scans++;
      return query.call(this, selector);
    };
    window.IntersectionObserver = class extends IntersectionObserver {
      observe(target) {
        if (target.matches("[data-synergy-name]")) stats.synergyObservers.add(this);
        return super.observe(target);
      }
      disconnect() {
        stats.synergyObservers.delete(this);
        return super.disconnect();
      }
    };
    const schedule = window.setTimeout, cancel = window.clearTimeout;
    window.setTimeout = (callback, interval, ...args) => {
      if (interval < 1000 || !String(callback).includes("updateHomeGreeting")) return schedule(callback, interval, ...args);
      const id = schedule((...values) => {
        stats.greetingTimers.delete(id);
        callback(...values);
      }, interval, ...args);
      stats.greetingTimers.add(id);
      return id;
    };
    window.clearTimeout = id => { stats.greetingTimers.delete(id); cancel(id); };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...options) {
      if (kind !== "webgl" || !this.classList.contains("analysis-fire")) return getContext.call(this, kind, ...options);
      // Keep scheduling metrics independent of cloud GPU support. Visual output has its own browser regression.
      return new Proxy({}, { get(_context, method) {
        if (method === "drawArrays") return () => stats.draws++;
        return () => ({});
      } });
    };
    window.setResourceHidden = hidden => {
      Object.defineProperties(document, {
        hidden: { configurable: true, get: () => hidden },
        visibilityState: { configurable: true, get: () => hidden ? "hidden" : "visible" },
      });
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    async function go(route, selector) {
      await page.evaluate(route => { location.hash = route; }, route);
      await page.locator(selector).waitFor();
    }
    async function sampleFrames() {
      const start = await page.evaluate(() => window.resourceStats.frames);
      await delay(500);
      return (await page.evaluate(() => window.resourceStats.frames)) - start;
    }
    async function scrollScore(visible) {
      await page.locator("#ovrating").evaluate((number, visible) => {
        const screen = number.closest(".screen");
        if (visible) number.scrollIntoView({ block: "center", behavior: "instant" });
        else screen.scrollTo({ top: screen.scrollHeight, behavior: "instant" });
      }, visible);
      await delay(160);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(base + "#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
    await go("#/deck/gisa", "#ovrating");
    await page.locator(".analysis-fire").waitFor({ state: "attached" });
    await page.locator("#ovrating").waitFor();
    await scrollScore(true);
    await page.waitForFunction(() => window.resourceStats.draws > 0);
    const activeFrames = await sampleFrames();
    assert(activeFrames > 0, "visible canvas remains animated");
    await scrollScore(false);
    const offscreenFrames = await sampleFrames();
    await scrollScore(true);
    await page.evaluate(() => window.setResourceHidden(true));
    const hiddenFrames = await sampleFrames();
    const beforeResume = await page.evaluate(() => window.resourceStats.draws);
    await page.evaluate(() => window.setResourceHidden(false));
    await page.waitForFunction(before => window.resourceStats.draws > before, beforeResume);
    assert(await sampleFrames() > 0, "visible canvas resumes");
    for (let i = 0; i < 12; i++) {
      await go("#/list/gisa", "#listmain");
      await go("#/deck/gisa", "#ovrating");
    }
    await scrollScore(true);
    await page.locator(".analysis-fire").dispatchEvent("webglcontextlost");
    const bloom = page.locator(".forge-vector-burn .forge-bloom").first();
    await bloom.waitFor({ state: "attached" });
    await scrollScore(false);
    const fallbackPlayState = await bloom.evaluate(element => getComputedStyle(element).animationPlayState);
    await go("#/upgrades/gisa", ".synergy-candidates");
    await page.locator(".synergy-candidates summary").tap();
    await page.waitForFunction(() => window.resourceStats.synergyObservers.size === 1);
    const attachedSynergyObservers = await page.evaluate(() => new Promise(resolve => {
      window.addEventListener("hashchange", () => resolve(window.resourceStats.synergyObservers.size), { once: true });
      location.hash = "#/home";
    }));
    await page.locator("#home-title").waitFor();
    await page.waitForFunction(() => window.resourceStats.greetingTimers.size === 1);
    await page.evaluate(() => window.setResourceHidden(true));
    const hiddenGreetingTimers = await page.evaluate(() => window.resourceStats.greetingTimers.size);
    await page.evaluate(() => window.setResourceHidden(false));
    await page.waitForFunction(() => window.resourceStats.greetingTimers.size === 1);
    await go("#/decks", "#deck-library-title");
    const { scans, greetingTimers } = await page.evaluate(() => ({
      scans: window.resourceStats.scans, greetingTimers: window.resourceStats.greetingTimers.size,
    }));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ profile, activeFrames, offscreenFrames, hiddenFrames, scans, hiddenGreetingTimers,
      greetingTimers, fallbackPlayState, attachedSynergyObservers }));
    if (!baseline) {
      assert.equal(offscreenFrames, 0);
      assert.equal(hiddenFrames, 0);
      assert.equal(scans, 0);
      assert.equal(hiddenGreetingTimers, 0);
      assert.equal(greetingTimers, 0);
      assert.equal(fallbackPlayState, "paused");
      assert.equal(attachedSynergyObservers, 0);
    }
  } finally { await context.close(); }
}

async function main() {
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const profile of useWebKit ? ["iPhone SE"] : ["iPhone 13", "Pixel 7"]) await run(browser, profile);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
