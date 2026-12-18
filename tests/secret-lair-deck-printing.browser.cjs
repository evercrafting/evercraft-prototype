const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");
const source = require("./fixtures/secret-lair-deck-printing.json");
const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const exact = source.printing, drop = source.product;
const deck = {id:"arrakis-qa", name:"Arrakis release regression", kind:"personal", cmd:[],
  cards:{"weathered-wayfarer":1}, pr:{}};
// Use the real Oracle metadata bundled with the same release, without
// selecting that printing on the disposable library's canonical card.
const {s,n,oid,ot,tl,ci,legal}=require("../feed5.json").sl.find(item=>item.id===drop.id).cards.find(card=>card.oid===exact[1]);
const card = {s,n,oid,ot,tl,ci,legal};
const localDate = new Date("2026-12-11T18:20:00Z");
const artwork='<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"></svg>';

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (wk ? webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}) : chromium.launch({
    executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]
  }));
  try {
    for (const scenario of ["guest","already-selected","different-printing"]) {
      const errors = [];
      const context = await browser.newContext({
        ...devices[wk ? "iPhone 13" : "Pixel 7"], serviceWorkers:"block",
        viewport:{width:390,height:844}, reducedMotion:"reduce"
      });
      const saved = scenario === "already-selected" ? {...deck,pr:{
        "weathered-wayfarer":{sid:exact[8],set:exact[2],cn:exact[3],lang:"en"}
      }} : deck;
      await useLocalLibrary(context, "Disposable release fixture", {
        decks:scenario === "guest" ? {} : {[saved.id]: saved}, cardDB:{[s]:card}
      });
      await context.route(url => url.origin !== new URL(host.base).origin, route => {
        const url = new URL(route.request().url());
        const headers = {"access-control-allow-origin":"*"};
        if (url.pathname.endsWith("/card-data/releases.json"))
          return route.fulfill({headers,json:{schema:1,asOf:"2026-12-11",previews:[],prints:[exact]}});
        if (url.pathname.endsWith("/product-data/products.json"))
          return route.fulfill({headers,json:{schema:1,precons:[],sl:[drop]}});
        if (route.request().resourceType() === "image")
          return route.fulfill({headers,contentType:"image/svg+xml",body:artwork});
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on("pageerror", error => errors.push(error.message));
      await page.clock.setFixedTime(localDate);
      await page.goto(host.base + "#/new/sl");
      const tile = page.locator('[data-release-id="' + drop.id + '"]');
      await tile.waitFor().catch(async e => {
        console.error(scenario, page.url(), errors, (await page.locator("body").innerText()).slice(0,1500));
        throw e;
      });
      const details = tile.locator("details").first();
      if (await details.count()) await details.locator("summary").click();
      const link = tile.getByRole("link",{name:"See printings",exact:true});
      if (scenario !== "different-printing") {
        assert.equal(await link.count(),0, scenario + " must not get a deck printing link");
      } else {
        await tile.getByText(/New printing of Weathered Wayfarer/).waitFor().catch(error => {
          console.error("Matched release errors:",errors);
          throw error;
        });
        const href = await link.getAttribute("href");
        const [path, query] = href.split("?");
        assert.equal(path,"#/list/arrakis-qa/c/weathered-wayfarer");
        assert.deepEqual(Object.fromEntries(new URLSearchParams(query)),{
          print:"1",set:exact[2],cn:exact[3],finish:exact[5][0]
        });
        await link.click();
        await page.waitForURL(url => decodeURIComponent(url.hash) === href);
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.ec5).decks["arrakis-qa"].cards["weathered-wayfarer"]),1);
      }
      assert.deepEqual(errors,[]);
      await context.close();
    }
    console.log((wk ? "WebKit" : "Chromium") + " PASS: published Arrakis drop and exact SLD #2921 deck link; no active match for guest or already-selected printing; disposable deck unchanged");
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
