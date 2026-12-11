const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8336/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await context.addInitScript(() => {
      window.EvercraftAccount = { localAccess: () => true };
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      window.textReveals = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const animation = animate.call(this, frames, options);
        if (this.matches("#home-title, .deck-library-display-name, .deck-library-label, .deck-library-count, .cards-masthead h1, .tools-hero h1, .bar-title")) {
          window.textReveals.push({ target: this, frames, options, animation });
        }
        return animation;
      };
    });
    const page = await context.newPage();
    const count = () => page.evaluate(() => window.textReveals.length);
    const navigate = async (route, title, expected) => {
      const before = await count();
      await page.evaluate(route => { location.hash = "#/" + route; }, route);
      await page.locator(title).waitFor();
      if (expected) await page.waitForFunction(n => window.textReveals.length >= n, before + expected);
      assert.equal(await count(), before + expected, route);
    };

    await page.goto(base + "#/home");
    await page.waitForFunction(() => window.textReveals?.length === 1);
    await navigate("decks", "#deck-library-title", 3);
    const libraryMotion = await page.evaluate(() => window.textReveals.slice(1, 3).map(({target,frames,options}) => ({
      target: target.className, start: frames[0], delay: options.delay
    })));
    assert.deepEqual(libraryMotion, [
      {target:"deck-library-display-name", start:{opacity:.15,transform:"translateX(-12px)"}, delay:0},
      {target:"deck-library-label", start:{opacity:0}, delay:140}
    ]);
    const label = page.locator(".deck-library-count");
    const layoutBox = () => label.evaluate(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]);
    const initialBox = await layoutBox();
    await label.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    assert.deepEqual(await layoutBox(), initialBox);
    if (await page.locator(".deck-search-toggle").count()) {
      await page.locator(".deck-search-toggle").click();
      await page.locator(".deck-search input").fill("Gisa");
      await page.locator(".deck-search input").clear();
      assert.equal(await count(), 4);
    }
    const screen = page.locator("main.screen");
    await screen.evaluate(el => new Promise((resolve, reject) => {
      const title = el.querySelector("#deck-library-title");
      const bar = el.previousElementSibling;
      const timeout = setTimeout(() => {
        el.removeEventListener("scroll", delivered);
        reject(new Error("The library title did not scroll out of view"));
      }, 5000);
      function delivered() {
        const top = Math.max(el.getBoundingClientRect().top,
          bar?.classList.contains("bar") ? bar.getBoundingClientRect().bottom : 0);
        if (title.getBoundingClientRect().bottom > top) return;
        clearTimeout(timeout);
        el.removeEventListener("scroll", delivered);
        resolve();
      }
      // Wait for the browser to deliver the outward scroll before reversing it.
      el.addEventListener("scroll", delivered);
      el.scrollTo({ top: 1000, behavior: "instant" });
    }));
    await screen.evaluate(el => el.scrollTo({top:0,behavior:"instant"}));
    await page.waitForFunction(() => window.textReveals.length === 6);
    await navigate("cards", ".cards-masthead h1", 1);
    await navigate("new", ".magic-screen .cards-masthead h1", 1);
    await navigate("tools", ".tools-hero h1", 1);
    for (const tool of ["scan", "ask", "stack"]) {
      await navigate("tools/" + tool, ".tool-workspace-" + tool, 1);
    }
    const reveals = await page.evaluate(() => window.textReveals.map(({ frames, options, animation }) => ({
      frames, duration: options.duration, id: animation.id
    })));
    assert.ok(reveals.every(reveal => reveal.id === "evercraft-text-reveal" &&
      reveal.duration >= 400 && reveal.frames[0].opacity <= .2 && reveal.frames[1].opacity === 1));

    assert.equal(reveals[0].frames[0].transform, "translateY(5px)");
    assert.equal(reveals[1].frames[0].transform, "translateX(-12px)");

    const titleAnimations = await page.evaluate(() => {
      const selectors=["#home-title",".deck-library-count",".cards-page:not(.magic-screen) h1",".tools-hero h1"];
      return selectors.map(selector=>{
        const {frames,options}=window.textReveals.find(({target})=>target.matches(selector));
        return {frames,options};
      });
    });
    assert.equal(titleAnimations[0].options.duration,440);
    assert.equal(titleAnimations[0].options.delay,0);
    for(const animation of titleAnimations.slice(1)) assert.deepEqual(animation,titleAnimations[0]);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.getAnimations().every(animation => animation.id !== "evercraft-text-reveal"));
    await navigate("decks", "#deck-library-title", 0);
    await navigate("home", ".hello h1", 0);
    assert.equal(await page.locator(".hello").getAttribute("data-home-intro"), null);
    console.log("Text fades, scroll replay, stable search, tool headings and reduced motion passed at phone width.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
