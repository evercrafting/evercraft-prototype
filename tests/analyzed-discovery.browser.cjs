const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    let feedRequests=0;
    await context.route("**/feed5.json?*", async route=>{
      feedRequests++;
      const response=await route.fetch();
      const feed=await response.json();
      feed.previews=feed.previews.filter(item=>["spot-felis-catus","peace-in-our-time","gargantos-the-endbringer","penance-stare","the-darkhold","hela-mistress-of-darkness"].includes(item.card.s));
      await route.fulfill({json:feed});
    });
    await context.addInitScript(() => {
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: {name:"QA"} });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(base+"#/home");
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    assert.equal(await page.locator("#home-fits-title").count(),0,"Home omits an empty personal recommendations shelf");
    await page.goto(base+"#/cards");
    const fits=page.locator('[data-a="cxfits"]');
    await fits.waitFor();
    assert.equal(await fits.locator(".n").count(),0);
    await fits.click();
    await page.getByText(/Analyze a saved deck first/).waitFor();
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      // Give the isolated catalogue fixtures the same status as saved personal decks.
      state.decks.gandalf.kind="personal";
      state.decks.gisa.kind="personal";
      localStorage.ec5=JSON.stringify(state);
    });
    await page.goto(base+"#/analysis/gandalf");
    await page.reload();
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
    assert.equal(feedRequests,1,"analysis reuses the fresh bundled discovery feed");
    await page.goto(base+"#/cards");
    const spot=page.locator(".fitem-row").filter({hasText:"Spot, Felis catus"});
    await spot.getByText(/Could fit Gandalf/).first().waitFor();
    assert.equal(await page.locator(".fitem-row").filter({hasText:"Peace in Our Time"}).count(),0);
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.decks.fitCopy={...state.decks.gandalf,id:"fitCopy",name:"Second token deck"};
      localStorage.ec5=JSON.stringify(state);
    });
    await page.reload();
    await spot.getByText("+1 more",{exact:true}).waitFor();
    await page.locator('[data-a="cxfitmanage"]').click();
    const deckSearch=page.getByRole("searchbox",{name:"Find a deck"});
    assert.equal(await deckSearch.isEnabled(),true);
    const stable=await deckSearch.boundingBox();
    await deckSearch.tap();
    assert.equal(await deckSearch.evaluate(el=>document.activeElement===el),true);
    assert.deepEqual(await deckSearch.boundingBox(),stable);
    await deckSearch.fill("Second token");
    const second=page.locator('[data-a="cxfitdeck"][data-d="fitCopy"]');
    await second.click();
    assert.equal(await second.getAttribute("aria-pressed"),"false");
    assert.equal(await deckSearch.inputValue(),"Second token");
    await page.getByRole("status").filter({hasText:/1 of 2 analyzed decks selected/}).waitFor();
    await page.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await spot.getByText("+1 more",{exact:true}).count(),0);
    await page.reload();
    await spot.getByText(/Could fit Gandalf/).first().waitFor();
    assert.equal(await spot.getByText("+1 more",{exact:true}).count(),0);

    await spot.locator(".frow").first().click();
    await page.getByText(/Gandalf the White doubles this trigger/).first().waitFor();
    await page.goto(base+"#/home");
    await page.getByRole("heading",{name:/New for your decks/i}).waitFor();
    await page.locator("#home-new-cards").getByText(/Spot, Felis catus/).waitFor();
    await page.clock.setFixedTime(new Date("2026-12-14T18:00:00Z"));
    await page.goto(base+"#/cards");
    await fits.waitFor();
    assert.equal(await spot.count(),0);
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.decks.gandalf.runs.at(-1).inputsKey="stale";
      state.decks.fitCopy.runs.at(-1).inputsKey="stale";
      localStorage.ec5=JSON.stringify(state);
    });
    await page.reload();
    await page.getByText(/Analyze a saved deck first/).waitFor();
    assert.equal(await spot.count(),0);
    await page.locator('[data-a="cxfits"]').click();
    await spot.locator(".frow").first().tap();
    const cardSheet=page.locator(".cdsheet");
    const add=cardSheet.getByRole("button",{name:"Add to deck",exact:true});
    assert.equal(await add.getAttribute("aria-expanded"),"false");
    await add.tap();
    await cardSheet.getByRole("button",{name:"Add to deck: Second token deck",exact:true}).tap();
    await cardSheet.waitFor({state:"hidden"});
    await page.locator("#success-announcement").getByText(/Added Spot, Felis catus.*Second token deck/).waitFor();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards["spot-felis-catus"]),undefined);
    await page.clock.setFixedTime(new Date("2026-12-08T18:00:00Z"));
    await page.goto(base+"#/deck/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
    await page.goto(base+"#/cards");
    await page.getByRole("tab",{name:"Upcoming Cards",exact:true}).click();
    const hela=page.locator(".fitem-row").filter({hasText:"Hela, Mistress of Darkness"});
    const darkhold=page.locator(".fitem-row").filter({hasText:"The Darkhold"});
    await hela.getByText(/Could fit Ghoulcaller Gisa/).waitFor();
    await darkhold.getByText(/Could fit Ghoulcaller Gisa/).waitFor();
    await fits.click();
    const gisaFitManage=page.locator('[data-a="cxfitmanage"]');
    await gisaFitManage.click();
    for(const other of await page.locator('[data-a="cxfitdeck"][aria-pressed="true"]').all()){
      if(await other.getAttribute("data-d")!=="gisa")await other.click();
    }
    await page.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await page.locator(".fitem-row").filter({hasText:"Penance Stare"}).count(),0);
    assert.equal(await page.locator(".fitem-row").filter({hasText:"Gargantos, the Endbringer"}).count(),0);
    await darkhold.locator(".frow").click();
    await page.getByText(/Conditional draw engine.*lose 1 life for each card in hand/).waitFor();
    await page.locator("#cdleg").filter({hasText:/Not yet legal/i}).waitFor();
    await page.goto(base+"#/analysis/gisa");
    const lastRun=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.at(-1));
    const before=await lastRun();
    let manifestChecks=0;
    const revision="20261208180100";
    await context.route("**/card-data/catalog.json",route=>{
      manifestChecks++;
      return route.fulfill({json:{schema:1,revision}});
    });
    await context.route("**/catalog/"+revision+"/upgrade-catalog-*.bin",route=>
      route.fulfill({path:require("node:path").resolve(__dirname,"..",new URL(route.request().url()).pathname.split("/").at(-1))}));
    await page.locator("#analysis-rerun").click();
    await page.waitForFunction(revision=>JSON.parse(localStorage.ec5).decks.gisa.runs.at(-1).recommendations.catalog===revision,revision);
    const published=await lastRun();
    assert.equal(manifestChecks,1);
    assert.deepEqual(published.list,before.list);
    assert.equal(published.score,before.score);
    assert.equal(published.bracket,before.bracket);
    assert.deepEqual(published.recommendations.fits,before.recommendations.fits);
    assert.deepEqual(published.recommendations.checkedReveals,before.recommendations.checkedReveals);
    assert(published.recommendations.checkedReveals.length>0,"analysis records which releases it evaluated");
    assert(published.engine.synergyFits.length&&published.engine.synergyCandidates.length);
    await context.route("**/card-data/catalog.json",route=>route.abort());
    await page.locator("#analysis-rerun").click();
    await page.getByRole("status").filter({hasText:"Couldn’t refresh recommendation data"}).waitFor();
    assert.deepEqual(await lastRun(),published);
    assert.deepEqual(errors,[]);
    console.log("Actual analysis unlocks evidence-based fits, release age expires matches, and stale analysis clears the filter.");
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
