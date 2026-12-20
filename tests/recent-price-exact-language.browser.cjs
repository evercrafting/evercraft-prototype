const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");
const { rows: { en, ja } } = require("./fixtures/recent-price-bilingual.json");
const etchedJa = require("./fixtures/retailer-etched-ja.json");
const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const artwork = '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"></svg>';

(async () => {
  const server = await serveHomeScreen(() => process.cwd());
  let browser;
  try {
    browser = await (wk ? webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}) :
      chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disk-cache-size=8388608"]}));
    const cases = [["foreign exact",ja,"foil",ja],["English exact",en,"nonfoil",en],
      ["foreign returned wrong edition",ja,"foil",en],["foreign unavailable",ja,"foil",null],["Japanese etched retailer",etchedJa,"etched",etchedJa]];
    for (const [name, requested, finish, response] of cases) {
      const ctx = await browser.newContext({...devices[wk ? "iPhone 13" : "Pixel 7"],
        viewport:{width:390,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
      try {
        const saved = {slug:requested===etchedJa?"counterspell":"sol-ring",name:requested.name,id:requested.id,set:requested.set,
          cn:requested.collector_number,finish};
        const localCard=requested===etchedJa?{counterspell:{s:"counterspell",n:etchedJa.name,oid:etchedJa.oracle_id,
          sid:etchedJa.id,set:etchedJa.set,setName:etchedJa.set_name,cn:etchedJa.collector_number,lang:etchedJa.lang,
          tl:etchedJa.type_line,mv:etchedJa.cmc,mc:etchedJa.mana_cost,remote:etchedJa.image_uris,fin:etchedJa.finishes}}:{};
        await useLocalLibrary(ctx,"Disposable exact recent price",{priceChecks:[saved],cardDB:localCard});
        const calls=[];
        let releaseRequest;
        const gate=new Promise(resolve=>{releaseRequest=resolve;});
        const origin=new URL(server.base).origin;
        await ctx.route(url=>url.origin!==origin,async route=>{
          const url=new URL(route.request().url()), headers={"access-control-allow-origin":"*"};
          if(url.hostname==="api.scryfall.com"){
            if(route.request().method()==="OPTIONS")return route.fulfill({status:204,
              headers:{...headers,"access-control-allow-methods":"POST,GET","access-control-allow-headers":"content-type,accept"}});
            if(url.pathname==="/cards/search")return route.fulfill({headers,json:{data:[en],has_more:false}});
            if(url.pathname==="/cards/collection"){
              const ids=route.request().postDataJSON().identifiers.map(item=>item.id);
              return route.fulfill({headers,json:{data:[en,ja].filter(card=>ids.includes(card.id)),not_found:[]}});
            }
            if(url.pathname==="/cards/fic/359"){calls.push(url.pathname);await gate;return route.fulfill({headers,json:en});}
            if(url.pathname==="/cards/"+requested.id){calls.push(url.pathname);await gate;return route.fulfill({headers,status:response?200:404,json:response||{object:"error",status:404}});}
          }
          if(url.hostname==="cards.scryfall.io")return route.fulfill({headers,contentType:"image/svg+xml",body:artwork});
          return route.abort();
        });
        const page=await ctx.newPage();
        const errors=[];
        page.on("pageerror",error=>errors.push(error.message));
        page.setDefaultTimeout(12000);
        await page.goto(server.base+"#/tools/scan",{waitUntil:"domcontentloaded"});
        await page.locator("#price-history").getByRole("button",{name:new RegExp(requested.name,"i")}).tap();
        const link=page.locator("#cd-scryfall");
        assert.equal(await link.getAttribute("href"),null,"never expose a different printing while reopening");
        releaseRequest();
        if(name==="foreign returned wrong edition"||!response){
          await page.locator(".ec-notice-title").filter({hasText:/^Saved printing unavailable\. Confirm a printing to continue\.$/}).waitFor();
          assert.notEqual(await link.getAttribute("href"),ja.scryfall_uri);
          assert(!await page.locator("#cdstrip").locator('[data-cdp="'+ja.id+'"]').count());
        }else{
          await page.waitForFunction(uri=>{
            const href=document.querySelector("#cd-scryfall")?.getAttribute("href");
            const expected=new URL(uri);
            return !!href&&new URL(href).origin===expected.origin&&new URL(href).pathname===expected.pathname;
          },response.scryfall_uri)
            .catch(async error=>{console.error(name,JSON.stringify(calls),
              "displayed exact destination:",await link.getAttribute("href"),
              "message:",(await page.locator("body").innerText()).split("\n").find(line=>line.includes("Saved printing unavailable")));
              throw error;});
          assert.equal(await page.locator("#cdstrip").locator('[data-cdp="'+response.id+'"]').getAttribute("aria-pressed"),"true");
          assert.match(await page.locator("#cdfin").innerText(),finish==="etched"?/Etched · STA #78/i:finish==="foil"?/Foil · FIC #359/:/Non-foil · FIC #359/i);
          if(name==="Japanese etched retailer"){
            const retailer=new URL(await page.locator("#cdtcg[href]").getAttribute("href"));
            assert.equal(retailer.hostname,"www.tcgplayer.com");
            assert.equal(retailer.pathname,"/product/235164");
            assert.equal(retailer.searchParams.get("Printing"),"Foil");
            assert.equal(retailer.searchParams.get("Language"),process.env.EC_RETAILER_BASELINE==="1"?"English":null);
          }
          if(name==="foreign exact")assert.equal(await page.locator("#cdtcg[href]").count(),0,"a Japanese record without a retailer ID must not borrow the English cart");
        }
        assert.deepEqual(calls,["/cards/"+requested.id]);
        assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks),[saved]);
        assert.deepEqual(errors,[]);
      }finally{await ctx.close();}
    }
    console.log((wk?"WebKit":"Chromium")+" PASS saved exact JA and EN records, separate finish and link, deliberate mismatch fails closed, history unchanged");
  }finally{await browser?.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
