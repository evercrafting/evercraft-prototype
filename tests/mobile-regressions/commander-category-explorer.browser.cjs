const assert=require("node:assert/strict");
const fs=require("node:fs");
const zlib=require("node:zlib");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const shards=Array.from({length:6},(_,i)=>"upgrade-catalog-"+i+".bin");
const rows=shards.flatMap(f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(f))));
const publicRows=new Map(rows.map(r=>[r.oracle_id,r]));
const revision=new Date().toISOString().replace(/\D/g,"").slice(0,14);
const raw=r=>({id:r.oracle_id,oracle_id:r.oracle_id,name:r.name,type_line:r.type_line,oracle_text:r.oracle_text,
  color_identity:r.color_identity,cmc:r.cmc,mana_cost:r.mana_cost,keywords:r.keywords,layout:r.layout||"normal",
  legalities:{commander:r.legal_commander},set:"qa",collector_number:"1",released_at:"2024-01-01",
  finishes:["nonfoil"],prices:{usd:"0.25"},lang:"en",rarity:"rare",games:["paper"],
  image_uris:{normal:"https://cards.scryfall.io/fixture.jpg",large:"https://cards.scryfall.io/fixture.jpg"}});
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 const origin=new URL(server.base).origin;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Category explorer fixture");
    const requested=[];let manifestRequests=0;
    await ctx.route("**/*",route=>{
     const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     if(u.hostname==="raw.githubusercontent.com"&&u.pathname.endsWith("/card-data/catalog.json")){
      manifestRequests++;return route.fulfill({headers,json:{schema:1,revision}});}
     if(u.hostname==="raw.githubusercontent.com"&&shards.some(f=>u.pathname.endsWith("/"+f)))
      return route.fulfill({headers,path:shards.find(f=>u.pathname.endsWith("/"+f)),contentType:"application/octet-stream"});
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){
      const query=u.searchParams.get("q")||"",ids=[...query.matchAll(/oracleid:([0-9a-f-]{36})/g)].map(m=>m[1]);requested.push(ids);
      const results=ids.map(id=>publicRows.get(id)).filter(Boolean).map(raw);
      // The remote fixture deliberately returns one mismatched legal commander;
      // the actual UI must restrict its results to the admitted Oracle IDs.
      const extra=rows.find(r=>r.name==="Gandalf the White");
      if(ids.length&&extra&&!ids.includes(extra.oracle_id))results.push(raw(extra));
      return route.fulfill({headers,json:{data:results,has_more:false}});
     }
     if(u.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
     return route.fulfill({status:404,headers,contentType:"application/json",body:"{}"});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
    const button=page.getByRole("button",{name:/Explore mechanics & strategies/});
    await button.tap();
    const dialog=page.getByRole("dialog",{name:"Explore categories"});
    await dialog.waitFor();
    await page.waitForFunction(()=>document.querySelector(".commander-facet-list")?.getAttribute("aria-busy")==="false",{},{timeout:45000});
    const geometry=await dialog.evaluate(el=>({width:innerWidth,body:document.documentElement.scrollWidth,dialog:el.getBoundingClientRect().right,rows:[...el.querySelectorAll(".commander-facet-choice")].map(x=>x.getBoundingClientRect().height)}));
    assert(geometry.body<=geometry.width+1&&geometry.dialog<=geometry.width+1&&geometry.rows.length&&geometry.rows.every(h=>h>=44),JSON.stringify(geometry));
    const search=dialog.getByRole("searchbox",{name:"Search categories"});
    await search.fill("Time Lord");
    const choice=dialog.getByRole("button",{name:/^Time Lord .*commanders?/i});
    await choice.waitFor();await choice.tap();
    await dialog.waitFor({state:"detached"});
    const results=page.locator(".commander-results");
    await results.getByRole("heading",{name:"Time Lord commanders",exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    const selected=requested.filter(x=>x.length).at(-1);
    assert(selected?.length&&selected.length<=24);
    const names=await results.locator(".commander-cards [data-cxpick]").evaluateAll(nodes=>nodes.map(n=>n.textContent.trim()));
    // A result can use the existing Commander detail action rather than a
    // regular directory action. Assert an admitted card name is visible.
    const expected=selected.map(id=>publicRows.get(id)?.name).filter(Boolean);
    assert(expected.length>0);
    let found=false;for(const name of expected)if(await results.getByText(name,{exact:true}).count()){found=true;break}
    assert(found,"Expected at least one real admitted catalog result: "+JSON.stringify({expected,names}));
    assert.equal(await results.getByText("Gandalf the White",{exact:true}).count(),0);
    // Color changes must narrow the selected category, not silently drop it.
    const dial=page.locator(".commander-mana-dial");
    const narrowed=page.waitForRequest(r=>{const url=new URL(r.url());const q=url.searchParams.get("q")||"";return url.hostname==="api.scryfall.com"&&q.includes("oracleid:")&&q.includes("id>=w")});
    await dial.getByRole("button",{name:"White",exact:true}).tap();await narrowed;
    await results.getByRole("heading",{name:"Time Lord commanders",exact:true}).waitFor();
    assert.equal(await dial.getByRole("button",{name:"White",exact:true}).getAttribute("aria-pressed"),"true");
    await dial.getByRole("button",{name:"Reset",exact:true}).tap();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    await results.getByRole("heading",{name:"Time Lord commanders",exact:true}).waitFor();
    await results.getByRole("button",{name:"Explore categories",exact:true}).tap();
    await dialog.waitFor();
    await dialog.getByRole("button",{name:"Mechanics",exact:true}).tap();
    assert.equal(await dialog.getByRole("button",{name:"Mechanics",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await dialog.getByRole("button",{name:"Creature types",exact:true}).getAttribute("aria-pressed"),"false");
    assert.notEqual(await dialog.getByRole("button",{name:"Mechanics",exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor),await dialog.getByRole("button",{name:"Creature types",exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor));
    await search.fill("First strike");
    await dialog.getByRole("button",{name:/^First strike .*commanders?/i}).waitFor();
    await dialog.getByRole("button",{name:"Strategies",exact:true}).tap();
    await search.fill("Landfall");
    await dialog.getByRole("button",{name:/^Landfall .*commanders?/i}).waitFor();
    assert.equal(manifestRequests,1,"reopening the sheet uses the same verified snapshot without repeating catalog network work");
    await dialog.getByRole("button",{name:"Close categories",exact:true}).tap();
    await dialog.waitFor({state:"detached"});
    assert(await results.getByRole("button",{name:"Explore categories",exact:true}).evaluate(e=>e===document.activeElement));
    await page.locator('.commander-tabs [data-commander-tab="discover"]').tap();
    await page.getByRole("button",{name:/Explore mechanics & strategies/}).waitFor();
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
    assert.equal(await page.locator("[data-commander-facets]").count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine,width,"real catalog category search, exact-ID result guard, native close/focus and independent Card Directory PASS");
   }finally{await ctx.unrouteAll({behavior:"wait"});await ctx.close()}
  }
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
