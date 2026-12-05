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
        window.homeGreetingReveals = [];
        window.homeRolls = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          if(this.matches("[data-greeting-line],[data-greeting-name]")){
            window.homeRolls.push({part:this.hasAttribute("data-greeting-name")?"name":"line",frames,duration:options.duration,delay:options.delay});
          }
          if (this.id==="home-title") {
            window.homeGreetingReveals.push({ heading: this.textContent,
              greeting: this.parentElement.querySelector("#greet")?.textContent, frames, delay: options.delay });
          }
          return animate.call(this, frames, options);
        };
        // The installed account bootstrap is bound to the live Pages origin.
        window.EvercraftAccount = { localAccess: () => true };
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ profile: { name: "QA" } });
        window.launchHidden = location.search.includes("hidden-launch");
        Object.defineProperty(document, "hidden", { get: () => window.launchHidden });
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
      const originalBounds = await photo.boundingBox();
      await page.locator("#greet").evaluate(el => { el.querySelector("[data-greeting-name]").textContent = "AnExtraLongEverCraftProfileName"; });
      const greetingBounds = await page.locator(".home-masthead .hello").boundingBox();
      assert.ok(greetingBounds.x + greetingBounds.width <= originalBounds.x + originalBounds.width * .69);
      assert.ok(Math.abs(originalBounds.height - originalBounds.width * 941 / 1672) < 1);

      if (reducedMotion === "reduce") {
        assert.equal(await scene.isVisible(), false);
        assert.equal(await scene.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
        assert.equal(await page.evaluate(() => window.homeGreetingReveals.length), 0);
        assert.equal(await page.evaluate(() => window.homeRolls.length), 0);
      } else {
        await scene.waitFor();
        await page.waitForFunction(() => window.homeGreetingReveals.length === 1);
        const bounds = await photo.boundingBox();
        const decks = page.getByRole("link", { name: "Decks", exact: true });
        const home = page.getByRole("link", { name: "Home", exact: true });
        const snapshot = () => scene.evaluate(el => ({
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
        let previousPhase = start.phase;
        for (let visit = 0; visit < 3; visit++) {
          await decks.tap();
          await scene.waitFor({ state: "detached" });
          await home.tap();
          await scene.waitFor();
          const returned = await snapshot();
          assert.ok(returned.phase > previousPhase);
          previousPhase = returned.phase;
          await page.waitForFunction(count => window.homeGreetingReveals.length === count, visit + 2);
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
        await page.waitForFunction(() => window.homeGreetingReveals.length === 5);
        const screen = page.locator("main.screen");
        await screen.evaluate(el => new Promise(resolve => {
          el.addEventListener("scroll", resolve, { once: true });
          el.scrollTop = 650;
        }));
        await page.waitForFunction(() => document.querySelector("#greet").getBoundingClientRect().bottom < 50);
        await screen.evaluate(el => el.scrollTop = 0);
        await page.waitForFunction(() => window.homeGreetingReveals.length === 6);
        const reveals = await page.evaluate(() => window.homeGreetingReveals);
        assert.ok(reveals.every(reveal => reveal.heading === "Home" && reveal.frames.at(-1).opacity === 1));
        assert.match(reveals[0].greeting, /, QA$/);
        assert.equal(reveals[0].frames[0].opacity, .15);
        assert.equal(reveals[0].delay, 0);
        const rolls=await page.evaluate(()=>window.homeRolls);
        assert.equal(rolls.length,12);
        for(let i=0;i<rolls.length;i+=2){
          const [line,name]=rolls.slice(i,i+2);
          assert.deepEqual([line.part,name.part],["line","name"]);
          assert.equal(name.delay-line.delay,320);
          assert.equal(line.duration,1500);
          assert.equal(name.duration,1250);
          assert.deepEqual(line.frames,name.frames);
        }
        assert.deepEqual(rolls[0].frames,[
          {opacity:0,transform:"translate(-8px,-4px)"},
          {opacity:.55,transform:"translate(-1px,-3px)",offset:.57},
          {opacity:1,transform:"translate(0,0)"}
        ]);
        assert.equal(reveals[5].frames[0].opacity, .15);

        await page.goto(base + "?hidden-launch#/home");
        await page.locator("#greet").waitFor();
        assert.equal(await page.evaluate(() => window.homeGreetingReveals.length), 0);
        assert.equal(await page.evaluate(() => window.homeRolls.length), 0);
        await page.evaluate(() => {
          window.launchHidden = false;
          document.dispatchEvent(new Event("visibilitychange"));
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.waitForFunction(() => window.homeGreetingReveals.length === 1);
        await page.evaluate(() => {
          window.launchHidden = true;
          document.dispatchEvent(new Event("visibilitychange"));
          window.launchHidden = false;
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.waitForFunction(() => window.homeGreetingReveals.length === 2);
        assert.equal(await page.evaluate(() => window.homeRolls.length), 4);
      }
      await context.close();
    }
    console.log("Original Home still, cloud and bird motion, greeting on tab return and scroll, and Reduce Motion passed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
