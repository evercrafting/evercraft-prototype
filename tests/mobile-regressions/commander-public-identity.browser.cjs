const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const card=(i,name,colors)=>({
 name,id:"88888888-8888-4888-8888-"+String(i).padStart(12,"0"),
 oracle_id:"99999999-9999-4999-8999-"+String(i).padStart(12,"0"),type_line:"Legendary Creature — Human",
 oracle_text:"Whenever you attack, draw a card. Whenever you cast a creature spell, create a 1/1 creature token.",
 color_identity:colors,cmc:3,mana_cost:"{1}{W}{B}",legalities:{commander:"legal"},set:"qa",
 collector_number:String(i),released_at:"2024-01-01",finishes:["nonfoil"],prices:{usd:"0.25"},
 lang:"en",rarity:"rare",games:["paper"],layout:"normal",power:"2",toughness:"2"
});
const exact=card(1,"Identity Fixture Exact",["W","B"]),extra=card(2,"Identity Fixture Extra",["W","U","B"]);
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{
  transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes
 });
 const origin=new URL(server.base).origin;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const fixture=await commanderBrowserFixture();
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Commander public identity fixture",{prefs:{commanderBrowseFilters:{}}});
    const requests=[];
    await context.route("**/*",route=>{
     const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     const payload=fixture.routes.get(u.href);if(payload)return route.fulfill({body:payload,contentType:u.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){
      const q=u.searchParams.get("q")||"";requests.push(q);
      return route.fulfill({headers,json:{data:[exact,extra],has_more:false}});
     }
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/autocomplete")return route.fulfill({headers,json:{data:[]}});
     return route.fulfill({status:404,headers,contentType:"application/json",body:"{}"});
    });
    const page=await context.newPage();const errors=[];page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(25000);
    await page.goto(server.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
    const chooser=page.locator(".commander-mana-dial");
    await chooser.waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert.equal(await chooser.locator("[data-dial-color]").count(),6);
    assert.equal(await chooser.locator("[data-dial-mode]").count(),2);
    assert.equal(await page.locator("[data-commander-identity]").count(),0);
    const geometry=await chooser.evaluate(el=>({right:el.getBoundingClientRect().right,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,targets:[...el.querySelectorAll("button")].map(b=>b.getBoundingClientRect().height)}));
    assert(geometry.targets.every(h=>h>=44)&&geometry.right<=geometry.width+1&&!geometry.overflow,JSON.stringify(geometry));
    await chooser.getByRole("button",{name:"White",exact:true}).tap();
    await chooser.getByRole("button",{name:"Black",exact:true}).tap();
    await chooser.getByRole("button",{name:"Exact identity",exact:true}).tap();
    const results=page.locator("#cres");
    await results.getByText(exact.name,{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert(requests.some(q=>q.includes("id=wb")),JSON.stringify(requests));
    assert.equal(await results.getByText(extra.name,{exact:true}).count(),0,"exact local guard excludes extra colors even when provider includes them");
    await page.getByRole("button",{name:/^Advanced filters/}).tap();
    const form=page.locator(".directory-filter-form");
    assert.equal(await form.locator("[name=colorMode],[name=colorPip]").count(),0,"the dial is the only active color-identity control");
    await page.locator(".directory-filter-sheet").getByRole("button",{name:"Close",exact:true}).tap();
    assert.equal(await chooser.getByRole("button",{name:"Exact identity",exact:true}).getAttribute("aria-pressed"),"true");
    await chooser.getByRole("button",{name:"Contains",exact:true}).tap();
    await results.getByText(extra.name,{exact:true}).waitFor();
    assert(requests.some(q=>q.includes("id>=wb")),JSON.stringify(requests));
    await results.getByRole("button",{name:/Browse all/}).tap();
    await page.locator('.commander-tabs [data-commander-tab="discover"]').tap();
    await chooser.waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert.equal(await chooser.getByRole("button",{name:"White",exact:true}).getAttribute("aria-pressed"),"false");
    assert.equal(await chooser.getByRole("button",{name:"Black",exact:true}).getAttribute("aria-pressed"),"false");
    // Returning to the discovery landing clears narrowing, without changing Card Directory.
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
    assert.equal(await chooser.count(),0);
    assert.equal(await page.locator("[data-commander-identity]").count(),0);
    // Fresh DOM reusing a settled cached page must not remain busy or lose its
    // readiness marker when the catalog has already finished.
    await page.goto(server.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
    await chooser.waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert.deepEqual(errors,[]);
    await page.goto("about:blank");
    console.log(engine,width,"Commander radial identity, exact/inclusive query + guard, unique controls and independent directory PASS");
   }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
  }
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
