const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const baseCard = require("./fixtures/viewer-printings.json").find(row => row.name === "Sol Ring");
const exact = { ...baseCard, lang: "en", finishes: ["nonfoil", "foil", "etched"],
  prices: { usd: "2.20", usd_foil: "18.25", usd_etched: null, eur_etched: "7.55" } };
const foilMissing = {...exact, prices: { usd: "2.20", usd_foil: null }};
const related = { ...exact, id: "7f530b33-6766-4310-a3f2-3a0ef40cc501", collector_number:"810",
  released_at:"2020-01-01", prices: { usd: "3.10", usd_foil:"21.30" } };
const digital = { ...exact, id: "7f530b33-6766-4310-a3f2-3a0ef40cc502", games:["mtgo"],
  collector_number:"811", prices: {usd:null,usd_foil:null,tix:"10.00"} };
const missing = { ...exact, id: "7f530b33-6766-4310-a3f2-3a0ef40cc503", oracle_id:"7f530b33-6766-4310-a3f2-3a0ef40cc504",
  collector_number:"812", prices: { usd: "4.00", usd_foil: "3.00bad" } };
const fixtureResponse = { ...exact, image_uris: exact.image_uris };
const gisa={...exact,id:"da82290c-fa87-4f02-a6af-4162574db6fa",oracle_id:"26c4ce07-59b3-4ded-94d9-71067ca15389",
  name:"Ghoulcaller Gisa",set:"frc",collector_number:"20",finishes:["nonfoil"],prices:{usd:"3.10"}};
const mark = "Gn(),markLocalShell()";

async function main(){
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of web?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(context,"Pricing QA");
      let requested=[],batchAttempts=0,gateway=false,foilGaps=false;
      await context.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.origin===new URL(server.base).origin){
          if(url.pathname!=="/app.js")return route.continue();
          const response=await route.fetch(),source=await response.text();
          return route.fulfill({response,body:source.replace(mark,
            "window.pricingQA={rememberPriceRow,resolvePrice,priceSubject,quoteText,priceQuotes,priceRetry,fetchPrices,scanPriceLabel,recommendationQuote,deckPriceSummary,unit:()=>({h,ee,Pi}),load:ut,pricing:()=>j};"+mark)});
        }
        if(url.origin==="https://cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
        if(url.origin!=="https://api.scryfall.com")return route.abort();
        if(url.pathname==="/cards/collection"){
          const ids=route.request().postDataJSON().identifiers.map(entry=>entry.id);
          const wanted=(foilGaps?foilMissing:fixtureResponse);
          requested.push(...ids);
          if(ids.includes(exact.id)&&++batchAttempts===1&&gateway)return route.fulfill({status:503,json:{}});
          const data=[wanted,related,digital,missing,gisa].filter(row=>ids.includes(row.id));
          return route.fulfill({json:{object:"list",data,not_found:ids.filter(id=>!data.some(row=>row.id===id)).map(id=>({id}))}});
        }
        if(url.pathname==="/cards/search"){
          const q=url.searchParams.get("q")||"";
          return route.fulfill({json:{data:q.includes(exact.oracle_id)?[foilGaps?foilMissing:exact,related]:[],has_more:false}});
        }
        if(url.pathname==="/cards/named")return route.fulfill({json:fixtureResponse});
        if(url.pathname==="/cards/frc/20/en")return route.fulfill({json:gisa});
        return route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error"}});
      });
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(server.base+"#/decks");
      await page.waitForFunction(()=>!!window.pricingQA);
      await page.evaluate(({row,commander})=>{
        const state=JSON.parse(localStorage.ec5);
        const seed=window.pricingQA.unit().h.decks.gisa;
        state.decks??={};
        state.decks.pricefixture={...seed,id:"pricefixture",kind:"built",name:"Private pricing fixture",
          cards:{"ghoulcaller-gisa":1,"sol-ring":1},runs:[],pr:{"sol-ring":{id:row.id,set:row.set,cn:row.collector_number,finish:"foil",usd:null},
            "ghoulcaller-gisa":{id:commander.id,set:commander.set,cn:commander.collector_number,finish:"nonfoil",usd:null}}};
        localStorage.ec5=JSON.stringify(state);localStorage.removeItem("evercraft.public-price-quotes.v1");
      },{row:exact,commander:gisa});
      gateway=true;
      await page.goto(server.base+"?pricingQA=1#/list/pricefixture");
      await page.locator("#g-sol-ring button.open").tap();
      await page.waitForFunction(()=>document.querySelector("#vprice")?.textContent==="$18.25");
      assert(batchAttempts>=2,"Retries a gateway error");
      assert(requested.includes(exact.id));
      assert.equal(await page.evaluate(()=>window.pricingQA.deckPriceSummary([{s:"sol-ring"}],{"sol-ring":1}).usd),18.25);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.pricefixture.pr["sol-ring"].usd),null,"Refresh doesn't mutate saved printing");
      await page.getByRole("dialog",{name:"Card viewer"}).getByRole("button",{name:/Change printing/}).tap();
      const etched=page.locator('[data-fin="etched"]');
      await etched.waitFor();
      await etched.getByText("€7.55 · Cardmarket").waitFor();
      await page.goto(server.base+"#/cards");
      await page.evaluate(()=>window.pricingQA.load("sol-ring"));
      await page.locator('[data-cdp="'+exact.id+'"]').tap();
      await page.locator('[data-cdf="foil"]').tap();
      await page.waitForFunction(()=>document.querySelector("#cdprice")?.textContent==="$18.25");
      const result=await page.evaluate(({exact,related,digital,missing})=>{
        const p=window.pricingQA;
        p.priceQuotes.delete(exact.id);
        let age=Date.now()-7*3600000;
        p.rememberPriceRow(exact,age);
        const selected=p.priceSubject(null,exact,"foil");
        const last=p.resolvePrice(selected,{refresh:false});
        p.rememberPriceRow({...exact,prices:{usd:"5.00",usd_foil:null}},Date.now());
        const stillLast=p.resolvePrice(selected,{refresh:false});
        p.rememberPriceRow(related,Date.now());
        p.rememberPriceRow(digital,Date.now());
        p.rememberPriceRow(missing,Date.now());
        const stale=p.quoteText(last),scan=p.scanPriceLabel(digital,"foil");
        const upgrade=p.recommendationQuote({sid:missing.id,oid:missing.oracle_id,fin:["foil"],usd:null,priceEstimate:true});
        const wrong={...selected,oracle:missing.oracle_id};
        const noMismatchQuote=p.resolvePrice(wrong,{refresh:false});
        return {last,stillLast,stale,scan,upgrade,noMismatchQuote};
      },{exact,related,digital,missing});
      assert.equal(result.last.amount,18.25);
      assert.equal(result.stillLast.kind,"last");
      assert.match(result.stale,/Last verified/);
      assert.equal(result.upgrade,null,"Nonfoil is never borrowed for a missing foil");
      assert.equal(result.noMismatchQuote,null,"A stale printing reference must not attach another card's quote");
      await page.waitForFunction(row=>window.pricingQA.scanPriceLabel(row,"foil").includes("Estimate · paper printing, same finish"),digital);
      assert.equal(await page.evaluate(row=>window.pricingQA.scanPriceLabel(row,"foil"),digital),"$18.25 · Estimate · paper printing, same finish");
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(device+": exact refresh, retry, unmodified saved printing, Card Directory, alternate currency, stale cache, digital estimate and budget-safe missing foil passed");
    }
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
