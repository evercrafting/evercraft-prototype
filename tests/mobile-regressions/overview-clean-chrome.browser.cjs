const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";
(async () => {
  const server = await serveHomeScreen(() => process.cwd());
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"]
  }));
  try {
    for (const width of [320,390]) {
      const context = await browser.newContext({
        ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
        viewport: {width,height:844}, serviceWorkers:"block", reducedMotion:"reduce"
      });
      try {
        await useLocalLibrary(context,"Overview chrome QA");
        await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
        const page=await context.newPage();
        await page.goto(server.base+"#/decks");
        await page.locator('[data-dmore="gisa"]').waitFor();
        await page.locator('a[href="#/deck/gisa"]').first().tap();
        const overview=page.locator("main.deck-overview");
        const card=overview.locator(".lay-card").first();
        await card.waitFor();
        assert.equal(await page.locator("header.bar [data-a=drawer]").count(),0);
        assert.equal(await card.locator(".ec-card-print-sparkle").count(),0);
        const stats=overview.locator(".overview-key-stats");
        assert.deepEqual(await stats.locator("dt").allTextContents(),["Effective lands","Avg. mana value","Total cards"]);
        assert.equal(await stats.locator("dd svg").count(),0);
        const numbers=await stats.locator("dd").allTextContents();
        assert(numbers.every(x=>/\d/.test(x)),numbers.join(", "));
        assert.equal(await overview.locator("#herocredit").count(),1);
        assert.equal(await overview.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
        await card.tap();
        await page.locator(".viewer").waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".viewer").waitFor({state:"detached"});
        assert.deepEqual(await stats.locator("dd").allTextContents(),numbers);
        if(process.env.EC_CLEAN_OVERVIEW_SHOT)await page.screenshot({path:process.env.EC_CLEAN_OVERVIEW_SHOT+"-"+width+".png"});
        await page.getByRole("link",{name:"Decks",exact:true}).tap();
        await page.getByRole("button",{name:"Open menu",exact:true}).waitFor();
        await page.locator('[data-dmore="gisa"]').tap();
        await page.getByText("Deck options",{exact:true}).waitFor();
        console.log(engine,width,"Overview cleanup, stats, viewer and existing menu access PASS");
      } finally {await context.close();}
    }
  } finally {await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
