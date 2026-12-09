const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8336/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.addInitScript(() => {
      window.EvercraftAccount = { localAccess: () => true };
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      window.greetingAnimations = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.id==="home-title") {
          window.greetingAnimations.push({ target: this.id, frames });
        }
        return animate.call(this, frames, options);
      };
    });
    let releaseCover;
    let coverGate,releaseRecent,recentGate;
    await context.route(url => url.origin !== new URL(base).origin, async route => {
      if (new URL(route.request().url()).hostname !== "cards.scryfall.io") return route.abort();
      if (route.request().url() === "https://cards.scryfall.io/test-cover.jpg") await coverGate;
      if (route.request().url() === "https://cards.scryfall.io/test-recent.jpg") await recentGate;
      await route.fulfill({ path: path.join(__dirname, "../img/ghoulcaller-gisa-art.webp") });
    });
    let page = await context.newPage();
    await page.goto(base + "#/decks");
    await page.getByRole("button", { name: "New Deck", exact: true }).tap();
    await page.getByRole("button", { name: /Build from scratch/ }).tap();
    const sheet = page.getByRole("dialog", { name: "Build from scratch" });
    await sheet.locator("#ndname").fill("Cold launch fixture");
    await sheet.getByRole("searchbox").fill("Ghoulcaller");
    await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
    await sheet.getByRole("button", { name: "Create deck" }).tap();
    await page.waitForURL(/#\/list\/d/);
    const deckId = await page.evaluate(() => {
      const id = location.hash.split("/")[2];
      const state = JSON.parse(localStorage.ec5);
      state.decks[id].cover = { art: "https://cards.scryfall.io/test-cover.jpg" };
      state.decks.gisa.opened=Date.now()-60000;
      state.decks.gisa.cover={art:"https://cards.scryfall.io/test-recent.jpg"};
      localStorage.ec5 = JSON.stringify(state);
      return id;
    });
    await page.close();

    coverGate = new Promise(resolve => { releaseCover = resolve; });
    recentGate = new Promise(resolve => { releaseRecent = resolve; });
    let releaseMasthead;
    const mastheadGate = new Promise(resolve => { releaseMasthead = resolve; });
    await context.route("**/img/home-citadel.webp", async route => {
      await mastheadGate;
      await route.continue();
    });
    page = await context.newPage();
    await page.goto(base + "#/home", { waitUntil: "domcontentloaded" });
    const featured = page.locator("#dt-" + deckId);
    await featured.getByRole("heading", { name: "Cold launch fixture" }).waitFor();
    const front = featured.locator(".dt-card img");
    await front.evaluate(image => image.decode());
    const beforeRelease=await featured.evaluate(tile=>({
      front:getComputedStyle(tile.querySelector(".dt-card img")).visibility,
      cover:getComputedStyle(tile.querySelector(".bg")).visibility
    }));
    assert.equal(beforeRelease.cover,"visible");
    assert.equal(beforeRelease.front,"visible");
    assert.equal(typeof releaseCover, "function");
    releaseCover();
    await page.waitForFunction(id=>{
      const hero=document.querySelector("#dt-"+id+" .bg");
      return hero?.naturalWidth&&getComputedStyle(hero).visibility==="visible";
    },deckId);
    const recent=page.locator("#recent-gisa img");
    assert.equal(await recent.evaluate(image=>getComputedStyle(image).visibility),"visible");
    releaseRecent();
    await page.waitForFunction(() => [...document.querySelectorAll(".dtile img,.recent-deck > img")].every(image =>
      image.naturalWidth && getComputedStyle(image).visibility === "visible"));
    await featured.evaluate(el => { window.featured = el; window.resumeImage = el.querySelector(".bg"); });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.equal(await featured.evaluate(el => window.featured === el && window.resumeImage === el.querySelector(".bg")), true);

    const masthead = page.locator(".home-masthead-art");
    const greeting = page.locator("#greet");
    await page.waitForFunction(() => !document.querySelector(".hello[data-home-intro]"));
    const beforeArt = await masthead.boundingBox();
    assert.equal(await masthead.evaluate(image => image.naturalWidth), 0);
    await greeting.evaluate(node => {
      window.greetingText = node.firstChild;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await greeting.evaluate(node => node.firstChild === window.greetingText), true);
    releaseMasthead();
    await masthead.evaluate(image => image.decode());
    assert.deepEqual(await masthead.boundingBox(), beforeArt);
    const motion = await page.evaluate(() => window.greetingAnimations);
    assert.equal(motion.length, 1);
    assert.equal(motion[0].target, "home-title");
    assert.equal(motion[0].frames[0].transform,"translateY(5px)");
    await page.locator("main.screen").evaluate(el => new Promise(resolve => {
      el.addEventListener("scroll", resolve, { once: true });
      el.scrollTop = 650;
    }));
    await page.waitForFunction(() => document.querySelector("#greet").getBoundingClientRect().bottom < 50);
    await page.locator("main.screen").evaluate(el => el.scrollTop = 0);
    await page.waitForFunction(() => window.greetingAnimations.length === 2);

    const stored=await page.evaluate(()=>JSON.parse(localStorage.ec5));
    const cover="img/ghoulcaller-gisa-art.webp?qa=launch-cover";
    stored.decks[deckId].cover={art:cover};
    delete stored.decks.gisa.cover;
    const warmContext=await browser.newContext({...devices["iPhone 13"]});
    await warmContext.addInitScript(value=>{
      window.EvercraftAccount={localAccess:()=>true};
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify(value);
    },stored);
    const first=await warmContext.newPage();
    await first.goto(base+"#/home");
    const exactCover=new URL(cover,base).href;
    const deadline=Date.now()+20000;
    let launchReady=false;
    while(!launchReady&&Date.now()<deadline){
      launchReady=await first.evaluate(async url=>{
        if(!navigator.serviceWorker.controller)return false;
        const cache=await caches.open("ec5-launch-art-v1");
        return !!(await cache.match(url))&&!!(await caches.match("index.html"));
      },exactCover);
      if(!launchReady)await first.waitForTimeout(100);
    }
    assert(launchReady,"worker must control Home and persist the exact cover before going offline");
    await first.evaluate(async()=>{
      await caches.delete("ec5-tile-art-v1");
      await caches.delete("ec5-card-art-v1");
    });
    await first.close();
    await warmContext.setOffline(true);
    const relaunched=await warmContext.newPage();
    await relaunched.goto(base+"#/home");
    const freshCover=relaunched.locator("#dt-"+deckId+" .bg");
    await freshCover.evaluate(image=>image.decode());
    assert.equal(await freshCover.evaluate(image=>image.currentSrc),exactCover);
    assert.equal(await freshCover.evaluate(image=>getComputedStyle(image).visibility),"visible");
    const preload=relaunched.locator('head link[rel="preload"][as="image"]');
    assert((await preload.evaluateAll(links=>links.map(link=>link.href))).includes(exactCover));
    await warmContext.close();
    console.log("Cold Home kept its layout stable. A new offline tab restored the exact cover from the launch cache after the general art caches were removed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
