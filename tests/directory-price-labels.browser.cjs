const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const bundled=require("../feed5.json");
const card=require("./fixtures/viewer-printings.json").find(row=>row.name==="Sol Ring");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const editions=[
  {id:"a1111111-1111-4111-8111-111111111111",set:"qa",collector_number:"25",prices:{}},
  {id:"b2222222-2222-4222-8222-222222222222",set:"qb",collector_number:"59",prices:{usd_foil:"337.50"}},
  {id:"c3333333-3333-4333-8333-333333333333",set:"qc",collector_number:"8",prices:{eur_foil:"24.95"}},
].map((row,index)=>({...card,lang:"en",games:["paper"],finishes:["foil"],released_at:"2026-12-10",...row,
  // Card Directory shows each card once, so each price-label case is its own card.
  name:["Sol Ring","Arcane Signet","Austere Command"][index],
  oracle_id:[card.oracle_id,"0bc7f093-bef0-4f1a-852c-4b75ebf54838","09cc8709-fe10-472a-b05c-e89f3523018d"][index]}));
const comparable={...card,lang:"en",games:["paper"],finishes:["foil"],prices:{usd_foil:"15.36"},released_at:"2026-10-01"};
const feed={...bundled,prints:editions.map(row=>[row.name,row.oracle_id,row.set,row.collector_number,row.released_at,row.finishes,[],row.scryfall_uri,row.id])};

(async()=>{
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const server=await serveHomeScreen(()=>process.env.EVERCRAFT_SOURCE_ROOT||process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):bytes});
  try{
    for(const width of [320,390]){
      const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(context,"Price QA",{
          prefs:{cxView:"printings"},
          decks:{fixture:{id:"fixture",name:"Fixture deck",cmd:["gandalf-the-white"],cards:{plains:10,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}
        });
        let releaseComparable,fxRequests=0;
        const allowFx=process.env.EVERCRAFT_DIRECTORY_FX==="1";
        const gate=new Promise(resolve=>{releaseComparable=resolve;});
        await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
          const url=new URL(route.request().url());
          const json=(value,status=200)=>route.fulfill({json:value,status,headers:{"access-control-allow-origin":"*"}});
          if(url.hostname==="data-api.ecb.europa.eu"){
            fxRequests++;
            assert.equal(url.pathname,"/service/data/EXR/D.USD.EUR.SP00.A");
            assert.equal(route.request().headers().referer,undefined);
            if(!allowFx)return route.abort();
            return route.fulfill({contentType:"text/csv",headers:{"access-control-allow-origin":"*"},body:
              "KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS\nEXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-12-11,1.082,A"});
          }
          if(url.hostname==="api.scryfall.com"){
            if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,GET","access-control-allow-headers":"content-type,accept"}});
            if(url.pathname==="/cards/collection"){
              const ids=route.request().postDataJSON().identifiers.map(row=>row.id);
              return json({data:editions.filter(row=>ids.includes(row.id)),not_found:ids.filter(id=>!editions.some(row=>row.id===id)).map(id=>({id}))});
            }
            if(url.pathname==="/cards/search"){
              const query=url.searchParams.get("q")||"";
              if(query.includes("oracleid:")){await gate;return json({data:[comparable]});}
              return json({data:/sol ring/i.test(query)?[editions[0]]:[]});
            }
            if(url.pathname==="/cards/autocomplete")return json({data:[]});
            if(url.pathname.startsWith("/cards/"))return json({object:"error",status:404},404);
          }
          if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp")});
          return route.abort();
        });
        const page=await context.newPage(), errors=[];
        page.on("pageerror",err=>errors.push(err.message));
        page.setDefaultTimeout(22000);
        await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
        await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
        await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
        assert.equal(await page.getByRole("tab",{name:"New Printings",exact:true}).getAttribute("aria-selected"),"true");
        const qa=page.locator(".directory-card").filter({hasText:"Sol Ring"});
        const price=qa.locator(".directory-price");
        await price.getByText(/Checking/).waitFor();
        releaseComparable();
        const legacy=process.env.EVERCRAFT_EXPECT_VERBOSE_PRICE==="1";
        const label=legacy?"$15.36 · Estimate · other printing, same finish":"$15.36 est.";
        await price.getByText(label,{exact:true}).waitFor().catch(async error=>{console.log(await price.innerText(),errors);throw error;});
        await page.locator(".directory-card").filter({hasText:"Arcane Signet"}).locator(".directory-price").getByText("$337.50",{exact:true}).waitFor();
        await page.locator(".directory-card").filter({hasText:"Austere Command"}).locator(".directory-price").getByText(legacy?"€24.95 · Cardmarket":allowFx?"≈$27.00":"No USD price",{exact:true}).waitFor();
        if(!legacy){
          assert.equal(fxRequests,1);
          const qc=page.locator(".directory-card").filter({hasText:"Austere Command"});
          await qc.evaluate(el=>el.scrollIntoView({block:"center"}));
          const point=await qc.evaluate(el=>{
            const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
            return {x,y,hit:el.contains(document.elementFromPoint(x,y))};
          });
          assert.equal(point.hit,true);
          await page.touchscreen.tap(point.x,point.y);
          const sheet=page.locator(".directory-card-detail");
          await sheet.locator("#cdprice").getByText(allowFx?"≈$27.00":"No USD price",{exact:true}).waitFor();
          await sheet.getByText(/€24.95 original/).waitFor();
          if(allowFx)await sheet.getByRole("link",{name:/ECB reference rate 2026-12-11.*Not a checkout rate/}).waitFor();
          else await sheet.getByText(/No USD conversion available/).waitFor();
          await page.keyboard.press("Escape");
          await sheet.waitFor({state:"detached"});
        }
        assert.equal(await qa.getAttribute("data-cxpick"),"sol-ring");
        const dimensions=await price.evaluate(el=>({height:el.offsetHeight,line:parseFloat(getComputedStyle(el).lineHeight)}));
        assert.equal(dimensions.height>dimensions.line*1.5,legacy,JSON.stringify(dimensions));
        if(process.env.EVERCRAFT_PRICE_SHOTS){
          await qa.evaluate(el=>el.scrollIntoView({block:"center"}));
          await page.screenshot({path:path.join(process.env.EVERCRAFT_PRICE_SHOTS,engine+"-"+width+".png")});
        }
        await page.getByRole("button",{name:"List view"}).evaluate(el=>el.click());
        await page.locator(".directory-list .directory-price").getByText(label,{exact:true}).waitFor();
        await page.getByRole("button",{name:"Grid view"}).evaluate(el=>el.click());
        await price.getByText(label,{exact:true}).waitFor().catch(async error=>{console.log(await price.innerText(),errors);throw error;});
        await page.getByRole("tab",{name:"Recently Released",exact:true}).evaluate(el=>el.click());
        await page.locator("#cq").fill("Sol Ring");
        const row=page.locator('.directory-card[data-cxpick="sol-ring"]').first();
        await row.locator(".directory-price").getByText(label,{exact:true}).waitFor();
        await row.evaluate(el=>el.click());
        await page.locator(".directory-card-detail #cdprice").getByText(/other printing, same finish/).waitFor();
        if(allowFx&&!legacy){
          await page.keyboard.press("Escape");
          await page.locator(".directory-card-detail").waitFor({state:"detached"});
          await page.getByRole("button",{name:"Advanced filters"}).evaluate(el=>el.click());
          await page.getByText("More filters",{exact:true}).click();
          await page.getByLabel("Display currency").selectOption("EUR");
          await page.getByRole("button",{name:"Apply filters"}).evaluate(el=>el.click());
          await row.locator(".directory-price").getByText("≈€14.20 est.",{exact:true}).waitFor();
          assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).prefs.cxCurrency),"EUR");
          assert.equal(fxRequests,1);
        }
        assert.deepEqual(errors,[]);
        console.log(engine+" "+width+": async same-finish estimate, exact foil, EUR, grid/list and full detail provenance PASS");
      }finally{await context.close();}
    }
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
