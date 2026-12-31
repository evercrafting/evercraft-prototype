const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const width = Number(process.env.EVERCRAFT_QA_WIDTH || (wk ? 390 : 412));
const shotDir = process.env.EVERCRAFT_REVEALED_SETS_SHOTS;
const products = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/official-products.json"), "utf8"));

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (wk ? webkit.launch() : chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.EVERCRAFT_QA_CHROMIUM }));
  try {
    const desktop = width >= 1024;
    const ctx = await browser.newContext({
      ...(desktop ? {} : devices[wk ? "iPhone 13" : "Pixel 7"]),
      viewport: { width, height: desktop ? 900 : 844 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      timezoneId: "America/Chicago",
      reducedMotion: "reduce"
    });
    await useLocalLibrary(ctx, "Revealed sets QA");
    await ctx.addInitScript(value => {
      localStorage.setItem("ec5-official-products-v1", JSON.stringify(value));
    }, products);
    await ctx.route(url => url.origin !== new URL(host.base).origin, route => {
      const href = route.request().url();
      if (/^https:\/\/images\.ctfassets\.net\/s5n2t79q9icq\//.test(href)) return route.continue();
      const id = /([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(href)?.[1];
      const file = id && path.join(process.cwd(), "img/upcoming", id + ".webp");
      if (file && fs.existsSync(file)) return route.fulfill({ path: file, contentType: "image/webp" });
      if (/^https:\/\/cards\.scryfall\.io\//.test(href)) return route.continue();
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => {
      if (/access control checks|Failed to load resource/i.test(error.message)) return;
      errors.push(error.message);
    });

    await page.clock.setFixedTime(new Date("2026-12-22T18:00:00Z"));
    await page.goto(host.base + "#/new", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "New Releases", exact: true }).waitFor();
    await page.locator(".magic-expansion-row").waitFor();
    const activate = async locator => desktop ? locator.click() : locator.tap();
    const tabs=page.locator(".magic-tabs [role=tab]");
    assert.deepEqual(await tabs.allInnerTexts(),["Upcoming","Reveals","Precons","Secret Lair"]);
    const geometry=await tabs.evaluateAll(nodes=>nodes.map(node=>({w:node.getBoundingClientRect().width,h:node.getBoundingClientRect().height,clipped:node.scrollWidth>node.clientWidth+1})));
    assert(geometry.every(x=>x.h>=44&&!x.clipped&&Math.abs(x.w-geometry[0].w)<1));
    const hero=page.locator(".magic-expansion-feature");
    assert.match(await hero.innerText(),/Nauctis/);
    const marvel=page.locator(".magic-expansion-card").filter({hasText:"Marvel: Darkhold Destiny"}).first();
    await marvel.waitFor();
    await marvel.locator("img").evaluate(img=>img.decode());
    assert.ok(await marvel.locator("img").evaluate(img=>img.naturalWidth>=img.getBoundingClientRect().width));
    await activate(marvel);
    await hero.getByRole("heading",{name:"Marvel: Darkhold Destiny"}).waitFor();
    assert.ok(await page.locator(".magic-expansion-card").filter({hasText:"Nauctis"}).count());
    await activate(page.getByRole("tab",{name:"Reveals — Recently Revealed",exact:true}));
    await page.getByRole("heading",{name:/Recently Revealed/}).waitFor();
    assert.equal(await page.locator(".magic-preview-group,.magic-preview-set-tab,.magic-preview-set-banner,.magic-expansion-feature,.magic-expansion-schedule").count(),0);
    assert.equal(await page.locator(".magic-printings").count(),0);
    assert.equal(await page.locator(".magic-preview-results.directory-grid").count(),1);
    assert.ok(await page.locator(".magic-preview-results .directory-card").count()>0);
    if(shotDir)await page.screenshot({path:path.join(shotDir,(wk?"webkit":"chromium")+"-"+width+"-flat.png"),scale:"css"});
    await activate(page.getByRole("button", { name: "Preview list view" }));
    assert.ok(await page.locator(".magic-preview-results.directory-list").count());
    await activate(page.getByRole("button", { name: "Preview grid view" }));
    assert.equal(await page.getByRole("link", { name: "See all revealed cards" }).count(), 0);
    assert.equal(await page.locator(".magic-expansion-schedule").count(),0);
    assert.match(page.url(), /#\/new\/revealed$/);
    assert.equal(await page.locator(".magic-printings").count(), 0);

    await page.locator(".magic-preview-results .directory-card").last().waitFor();
    const clearance = await page.evaluate(() => {
      const screen = document.querySelector(".magic-screen");
      screen.scrollTop = screen.scrollHeight;
      const card = [...document.querySelectorAll(".magic-preview-results .directory-card")].at(-1);
      const dock = document.querySelector("#dock .cap") || document.querySelector("#dock");
      return {
        ok: card.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top + 1,
        cardBottom: card.getBoundingClientRect().bottom,
        dockTop: dock.getBoundingClientRect().top
      };
    });
    assert.ok(clearance.ok, "last revealed card must clear the bottom dock " + JSON.stringify(clearance));

    const card = page.locator(".magic-preview-results [data-cxpick]").first();
    await activate(card);
    await page.locator("body>.cdsheet").waitFor();
    await activate(page.getByRole("button", { name: "Close card detail" }));
    await page.locator("body>.cdsheet").waitFor({ state: "detached" });

    await page.goto(host.base + "#/cards", { waitUntil: "domcontentloaded" });
    await activate(page.getByRole("tab", { name: "New Printings", exact: true }));
    await page.getByRole("tab", { name: "New Printings", exact: true, selected: true }).waitFor();
    assert.ok(await page.locator(".directory-card").count() > 0);

    await page.goto(host.base + "#/new/printings", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "New Printings", exact: true }).waitFor();

    const dock = await page.locator("#dock .cap a, #dock .cap button").allInnerTexts();
    assert.deepEqual(dock.map(text => text.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 5), ["Home", "Decks", "Explore", "Forge", "Cards"]);

    assert.deepEqual(errors, []);

    const motion = await browser.newContext({
      ...(desktop ? {} : devices[wk ? "iPhone 13" : "Pixel 7"]),
      viewport: { width, height: desktop ? 900 : 844 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      timezoneId: "America/Chicago",
      reducedMotion: "no-preference"
    });
    await useLocalLibrary(motion, "Revealed sets motion QA");
    await motion.addInitScript(value => {
      localStorage.setItem("ec5-official-products-v1", JSON.stringify(value));
    }, products);
    await motion.route(url => url.origin !== new URL(host.base).origin, route => {
      const href = route.request().url();
      if (/^https:\/\/images\.ctfassets\.net\/s5n2t79q9icq\//.test(href)) return route.continue();
      const id = /([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(href)?.[1];
      const file = id && path.join(process.cwd(), "img/upcoming", id + ".webp");
      if (file && fs.existsSync(file)) return route.fulfill({ path: file, contentType: "image/webp" });
      if (/^https:\/\/cards\.scryfall\.io\//.test(href)) return route.continue();
      return route.abort();
    });
    const motionPage = await motion.newPage();
    await motionPage.goto(host.base + "#/new", { waitUntil: "domcontentloaded" });
    await motionPage.getByRole("tab",{name:"Upcoming Sets",exact:true}).waitFor();
    const motionTabs=motionPage.locator(".magic-tabs");
    await motionTabs.locator(".ec-seg-indicator[data-ready='1']").waitFor({state:"attached"});
    const tabMotion=async (label)=>{
      const target=motionPage.getByRole("tab",{name:label,exact:true});
      if(desktop)await target.click();else await target.tap();
      await target.and(motionPage.locator("[aria-selected=true]")).waitFor();
      await motionPage.waitForFunction(()=>{const rail=document.querySelector(".magic-tabs"),indicator=rail?.querySelector(".ec-seg-indicator"),selected=rail?.querySelector("[aria-selected=true]");return indicator&&selected&&Math.abs(indicator.getBoundingClientRect().left-selected.getBoundingClientRect().left)<3;});
    };
    await tabMotion("Reveals — Recently Revealed");
    await tabMotion("Upcoming Sets");
    await tabMotion("Reveals — Recently Revealed");
    await motion.close();

    console.log((wk ? "WebKit" : "Chromium"), width, "four peer tabs, hero selection, flat gallery, printings separation, dock clearance and tab motion PASS");
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
