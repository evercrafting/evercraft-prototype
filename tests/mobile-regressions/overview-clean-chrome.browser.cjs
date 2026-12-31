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
        await page.locator('a[href="#/list/gisa"]').first().tap();
        const deck=page.locator("#listmain");
        await deck.waitFor();
        assert.equal(await page.locator("main.deck-overview").count(),0);
        const card=deck.locator('[data-card="ghoulcaller-gisa"]').first();
        await card.waitFor();
        const stats=deck.locator("#decklist-stats");
        assert.deepEqual(await stats.locator("dt").allTextContents(),["Cards","Effective lands","Est. deck value"]);
        assert.equal(await deck.locator("#subtotal").count(),1);
        assert.equal(await deck.locator("#decklist-cover-rights").count(),1);
        assert.equal(await deck.locator(".deck-workspace-legality,.deck-workspace-identity,.deck-workspace-strategy,.deck-workspace-actions").count(),0);
        assert.equal(await deck.locator(".decklist-art-information").isVisible(),false);
        assert.equal(await stats.locator("dd").count(),3);
        const geometry=await stats.evaluate(el=>{
          const boxes=[...el.children].map(node=>node.getBoundingClientRect());
          const headings=[...el.querySelectorAll("dt")].map(node=>node.getBoundingClientRect());
          return {fits:el.scrollWidth<=el.clientWidth+1,aligned:headings.every(r=>Math.abs(r.top-headings[0].top)<=1),
            columns:boxes.every((r,i)=>i===0||r.left>=boxes[i-1].right-1)};
        });
        assert(Object.values(geometry).every(Boolean),JSON.stringify(geometry));
        // The deck value loads after first paint. Capture it once settled so the
        // comparison proves the viewer round trip leaves the real stats alone.
        await page.waitForFunction(()=>{
          const price=document.querySelector("#decklist-stats #deck-workspace-price");
          return price&&!price.hasAttribute("aria-busy")&&price.textContent!=="Loading…";
        });
        const numbers=await stats.locator("dd").allTextContents();
        assert.equal(await deck.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
        await card.tap();await page.locator(".viewer").waitFor();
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
