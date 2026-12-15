const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const solRing = require("./fixtures/viewer-printings.json").find(card=>card.set==="fic");
const img = require("node:path").resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp");

async function main(){
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8272/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
    await context.addInitScript(()=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
    });
    const newPrinting={...solRing,id:"281bf179-4ef2-4baa-80ee-a40b91c04088",set:"qa",set_name:"QA New Edition",collector_number:"101"};
    let searches=0,releaseSearch;
    const delayed=new Promise(resolve=>{releaseSearch=resolve});
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:img,contentType:"image/webp"});
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"&&url.searchParams.get("q")?.includes(solRing.oracle_id)){
        searches++;
        if(searches===1)return route.fulfill({json:{data:[solRing],has_more:false}});
        await delayed;
        return route.fulfill({json:{data:[newPrinting,solRing],has_more:false}});
      }
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    const openCard=()=>page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap();
    const picker=()=>page.locator(".sheet").filter({hasText:"Choose a printing"});
    const choose=()=>viewer.getByRole("button",{name:/Change printing/i}).tap();
    await page.goto(base+"#/list/gisa");
    await Promise.all([
      page.waitForResponse(response=>response.url().includes("/cards/search")&&response.url().includes(solRing.oracle_id)),
      openCard(),
    ]);
    assert.equal(searches,1,"opening the card prefetches editions");
    await choose();
    const original=picker().locator('[data-pid="'+solRing.id+'"]');
    await original.waitFor();
    await original.locator("img").evaluate(image=>image.decode());
    assert.equal(searches,1,"opening the picker reuses the prefetched list");

    await page.evaluate(async oracle=>{
      const cache=await caches.open("ec5-printing-metadata-v1");
      const key=new URL("printing-cache/"+oracle,location.href);
      const record=await (await cache.match(key)).json();
      record.checkedAt=0;
      await cache.put(key,new Response(JSON.stringify(record)));
    },solRing.oracle_id);
    await page.goto(base+"?stale=1#/list/gisa");
    await openCard();
    await choose();
    await original.waitFor();
    const current=picker().locator("#pkprev").getByText(/FIC #359/);
    await current.waitFor();
    assert.equal(await picker().getByText("QA New Edition",{exact:true}).count(),0);
    releaseSearch();
    await picker().getByText("QA New Edition",{exact:true}).waitFor();
    await current.waitFor();
    assert.equal(searches,2,"stale cache is refreshed once");
    console.log("Printing prefetch, stale first paint, live edition arrival and selection preservation passed.");
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
