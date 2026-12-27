// Card Viewer price row: no repeated "Scryfall · <finish>" subtitle under the price.
// The finish stays in the Change printing row and the Scryfall link stays in the panel credit.
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const print=require("./fixtures/viewer-printings.json")[0];
const slug="phyrexian-altar";
const registry={[slug]:{s:slug,n:print.name,tl:print.type_line,mc:print.mana_cost,mv:print.cmc,ci:print.color_identity,legal:"legal",oid:print.oracle_id,sid:print.id,fin:print.finishes,set:print.set,cn:print.collector_number,artist:print.artist,uri:print.scryfall_uri,remote:print.image_uris}};
const printing={id:print.id,set:print.set,cn:print.collector_number,set_name:print.set_name,finish:"foil",
  normal:print.image_uris.normal,large:print.image_uris.large,usd:60.90,prices:print.prices,
  tcg:print.tcgplayer_id,artist:print.artist,uri:print.scryfall_uri};
const fixture={id:"gandalf",name:"Card panel QA",kind:"sample",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,
  "phyrexian-altar":1,"sol-ring":1,"arcane-signet":1,plains:96},pr:{"phyrexian-altar":printing},runs:[],notes:[],newAt:{}};

async function inspect(panel){
  return panel.evaluate(el=>{
    const market=el.querySelector(".card-panel-market");
    const prc=market?.querySelector(".prc");
    return {
      subtitleCount:prc?prc.querySelectorAll(":scope > small").length:-1,
      marketText:market?.innerText||"",
      price:el.querySelector("#vprice")?.textContent||"",
      printing:el.querySelector(".card-panel-printing")?.innerText||"",
      creditLink:(el.querySelector(".card-panel-attribution a")?.textContent||"").trim(),
      creditHref:el.querySelector(".card-panel-attribution a")?.getAttribute("href")||"",
    };
  });
}

(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try {
  for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
   const base=new URL(server.base);
   const context=await browser.newContext({...devices[device],viewport:{width:390,height:844},serviceWorkers:"block"});
   await useLocalLibrary(context,"Card panel QA",{decks:{gandalf:fixture},cardDB:registry});
   const art=path.resolve(__dirname,"../img/sol-ring.webp");
   await context.route(url=>url.origin!==base.origin,route=>{
     const url=new URL(route.request().url());
     if(url.hostname==="cards.scryfall.io")return route.fulfill({path:art,contentType:"image/webp"});
     if(url.hostname==="api.scryfall.com"&&(url.pathname.includes(print.id)||url.searchParams.get("q")?.includes("oracleid:"+print.oracle_id)))
       return route.fulfill({json:url.pathname.includes(print.id)?print:{object:"list",data:[print],has_more:false}});
     return route.abort();
   });
   const page=await context.newPage(),errors=[]; page.setDefaultTimeout(12000);
   page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base.href+"#/list/gandalf");
   for(const [id,name,finish] of [["phyrexian-altar","Phyrexian Altar",/Foil/],["sol-ring","Sol Ring",/Non-foil/]]){
    await page.locator("#g-"+id+" button.open").tap();
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    const panel=viewer.locator(".card-detail-panel");
    await panel.getByRole("heading",{name,exact:true}).waitFor();
    await page.waitForTimeout(1500);
    const info=await inspect(panel);
    assert.equal(info.subtitleCount,0,name+": price block must not render a subtitle line: "+JSON.stringify(info));
    assert.doesNotMatch(info.marketText,/Scryfall/i,name+": price row must not repeat Scryfall");
    assert.doesNotMatch(info.marketText,/\b(Non-foil|Foil|Etched)\b/,name+": price row must not repeat the finish");
    assert.match(info.price,/\$|Price unavailable|Checking/,name+": price still shown");
    assert.match(info.printing,/Change printing/,name+": Change printing row present");
    assert.match(info.printing,finish,name+": Change printing row keeps the finish");
    assert.equal(info.creditLink,"Scryfall",name+": bottom-right Scryfall link kept");
    assert.match(info.creditHref,/scryfall\.com/,name+": Scryfall link target kept");
    console.log((wk?"WebKit":"Chromium")+" "+device+" "+name+": "+JSON.stringify({market:info.marketText.replace(/\n/g," | "),printing:info.printing.replace(/\n/g," | "),credit:info.creditLink}));
    await page.keyboard.press("Escape");
    await viewer.waitFor({state:"hidden",timeout:8000}).catch(async()=>{await page.goBack();});
    await page.waitForTimeout(600);
    if(!page.url().includes("#/list/gandalf")||await viewer.count()){await page.goto(base.href+"#/list/gandalf");await page.waitForTimeout(800);}
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log("Card Viewer price subtitle regression PASS");
 } finally { await browser.close(); await server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
