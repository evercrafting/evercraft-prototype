// Card Directory must never show the same card twice (same Oracle ID or same
// normalized name), while the Card Viewer still lists every printing.
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const live=require("./fixtures/card-directory-live-releases.json");
const astralPrints=require("./fixtures/astral-cornucopia-printings.json");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390),height=Number(process.env.EVERCRAFT_QA_HEIGHT||844);
const desktop=width>=1000;

// Duplicate preview rows (same card revealed twice under different feed IDs).
const previews=[...live.previews];
for(const row of live.previews)previews.push({...row,id:row.id+":dup"});
const shared={...live,previews};

const normalize=name=>String(name||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function duplicates(names){
  const seen=new Map();
  for(const name of names){const key=normalize(name);seen.set(key,(seen.get(key)||0)+1);}
  return [...seen].filter(([,count])=>count>1);
}

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...(desktop?{}:devices[engine==="webkit"?"iPhone 13":"Pixel 7"]),viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Directory dedupe QA",{prefs:{cxView:"printings"}});
    const cors={"access-control-allow-origin":"*"};
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
      const url=new URL(route.request().url());
      if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{...cors,"access-control-allow-methods":"POST,GET","access-control-allow-headers":"*"}});
      if(url.hostname==="raw.githubusercontent.com"&&url.pathname.endsWith("/card-data/releases.json"))
        return route.fulfill({json:shared,headers:cors});
      if(url.hostname==="api.scryfall.com"){
        const q=url.searchParams.get("q")||"";
        if(url.pathname==="/cards/search"&&url.searchParams.get("unique")==="prints"&&q.includes("oracleid:1bc42024-52da-4d93-8b47-544f0a4a72a1"))
          return route.fulfill({json:astralPrints,headers:cors});
        if(url.pathname==="/cards/search"){
          // Search provider returns the same card twice (e.g. exact-name supplement).
          const data=[...astralPrints.data.slice(0,1),...astralPrints.data.slice(1,3),...astralPrints.data.slice(0,1)];
          return route.fulfill({json:{object:"list",data,has_more:false,total_cards:data.length},headers:cors});
        }
        if(url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]},headers:cors});
        if(url.pathname==="/cards/collection")return route.fulfill({json:{data:[],not_found:[]},headers:cors});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(45000);
    await page.clock.setFixedTime(new Date("2026-12-21T18:00:00Z"));
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    const results=page.locator('[data-release-group="directory"]');
    const names=async list=>list.locator(".directory-card-name b, .fr-t b").allTextContents();
    const report={};
    async function showAll(){
      const seeAll=page.getByRole("button",{name:"See all",exact:true});
      if(await seeAll.count())await seeAll.first().evaluate(el=>el.click());
      for(let i=0;i<40;i++){
        const more=page.locator('.directory-page [data-a="cxmore"], [data-a="cxmore"]').first();
        const before=await results.locator("li").count();
        await page.locator(".directory-page").evaluate(el=>{el.scrollTop=el.scrollHeight}).catch(()=>{});
        if(await more.count())await more.evaluate(el=>el.click()).catch(()=>{});
        await page.waitForTimeout(250);
        if(await results.locator("li").count()===before&&!(await more.count()))break;
      }
    }
    for(const [tab,label] of [["printings","New Printings"],["released","Recently Released"],["upcoming","Upcoming Cards"]]){
      const button=page.getByRole("tab",{name:label,exact:true});
      if(await button.getAttribute("aria-selected")!=="true")await button.evaluate(el=>el.click());
      await page.waitForTimeout(800);
      if(tab==="printings")await showAll();
      for(const layout of ["Grid view","List view"]){
        const toggle=page.getByRole("button",{name:layout,exact:true}).first();
        if(await toggle.count()&&await toggle.getAttribute("aria-pressed")!=="true")await toggle.evaluate(el=>el.click());
        await page.waitForTimeout(300);
        const list=await names(results);
        report[tab+":"+layout]={count:list.length,duplicates:duplicates(list)};
        assert.ok(list.length>0,label+" rendered cards");
        assert.deepEqual(duplicates(list),[],label+" "+layout+" has duplicate cards: "+JSON.stringify(duplicates(list)));
        if(tab==="printings"){
          for(const name of ["Astral Cornucopia","Augur of Autumn","Austere Command"])
            assert.equal(list.filter(item=>item===name).length,1,name+" appears once");
          const astral=results.locator("li").filter({hasText:"Astral Cornucopia"});
          if(layout==="List view")assert.match(await astral.innerText(),/TRC (· )?#338/,"lowest collector number wins on the same release day");
          else{
            // Grid caption identifies the same lowest collector-number printing.
            assert.equal(await astral.locator(".ec-card-print-meta[data-print-set=trc][data-print-collector='338'] .ec-set-symbol").count(),1,"exact printing symbol and collector number");
            assert.equal(await astral.locator("[data-directory-exact]").first().getAttribute("data-directory-exact"),astralPrints.data.find(c=>c.collector_number==="338").id,"lowest collector number wins on the same release day");
          }
        }
      }
      await page.getByRole("button",{name:"Grid view",exact:true}).first().evaluate(el=>el.click()).catch(()=>{});
    }
    // Opening the deduplicated printing still lists every printing in the viewer.
    await page.getByRole("tab",{name:"New Printings",exact:true}).evaluate(el=>el.click());
    await page.waitForTimeout(500);
    await results.locator("li").filter({hasText:"Astral Cornucopia"}).locator("[data-cxpick]").first().evaluate(el=>el.click());
    const detail=page.locator(".directory-card-detail");
    await detail.waitFor();
    await detail.locator("#cdstrip [data-cdp]").first().waitFor();
    const strip=await detail.locator("#cdstrip [data-cdp]").count();
    report.viewerPrintings=strip;
    assert.ok(strip>=astralPrints.data.length,"viewer lists all "+astralPrints.data.length+" printings, got "+strip);
    const stripText=await detail.locator("#cdstrip").innerText();
    assert.match(stripText,/TRC #486|486/,"alternate printing remains selectable in the viewer");
    await page.keyboard.press("Escape");
    await detail.waitFor({state:"detached"});
    // Search results.
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    const search=page.locator("#cq");
    await search.waitFor();
    await search.fill("astral");
    const searchResults=page.locator('[data-release-group="directory-search"]');
    await searchResults.locator("li").first().waitFor();
    await page.waitForTimeout(800);
    const found=await names(searchResults);
    report.search={count:found.length,names:found,duplicates:duplicates(found)};
    assert.deepEqual(duplicates(found),[],"search results have duplicate cards");
    assert.deepEqual(errors,[]);
    console.log(engine+" "+width+"x"+height+": Card Directory dedupe PASS "+JSON.stringify(report));
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
