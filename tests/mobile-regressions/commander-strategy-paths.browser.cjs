const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const make=(name,n,oracle_text,legal="legal")=>{
 const id="88888888-8888-4888-8888-"+String(n).padStart(12,"0"),oid="99999999-9999-4999-8999-"+String(n).padStart(12,"0");
 return {id,oracle_id:oid,name,type_line:"Legendary Creature — Human",oracle_text,color_identity:["W"],cmc:4,mana_cost:"{3}{W}",legalities:{commander:legal},
  set:"clb",collector_number:String(n),released_at:"2025-01-01",finishes:["nonfoil"],prices:{usd:"2.00"},lang:"en",rarity:"rare",games:["paper"],
  image_uris:{normal:"https://cards.scryfall.io/normal/"+id+".jpg",large:"https://cards.scryfall.io/large/"+id+".jpg"}};
};
const rows=[
 make("Path Fixture Maker",1,"Whenever you attack, create a 1/1 white creature token."),
 make("Path Fixture Multiplier",2,"If one or more tokens would be created under your control, twice that many of those tokens are created instead."),
 make("Path Fixture Payoff",3,"At the beginning of each end step, if you created a token this turn, draw a card."),
 make("Path Fixture Ineligible",4,"Create a token.","banned")
];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Commander paths QA");
   const fixture=await commanderBrowserFixture(),requested=[];
   await context.route("**/*",route=>{
    const URLValue=new URL(route.request().url()),payload=fixture.routes.get(URLValue.href);
    if(payload)return route.fulfill({body:payload,contentType:URLValue.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
    if(URLValue.origin===new URL(host.base).origin)return route.continue();
    if(URLValue.hostname==="api.scryfall.com"&&URLValue.pathname==="/cards/search"){
     const q=URLValue.searchParams.get("q")||"";requested.push(q);
     return route.fulfill({json:{data:rows,has_more:false},headers:{"access-control-allow-origin":"*"}});
    }
    if(URLValue.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
    return route.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
   });
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(30000);
   await page.goto(host.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
   await page.locator('[data-commander-strategy="Tokens"]').tap();
   const panel=page.locator(".commander-pathfinder");
   await panel.waitFor();
   await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
   await panel.getByRole("button",{name:"Explore Path Fixture Maker"}).waitFor();
   for(const row of rows.slice(0,3))assert.equal(await panel.locator('[data-key="'+row.id+'"]').count(),1);
   assert.equal(await panel.getByText("Path Fixture Ineligible",{exact:true}).count(),0);
   assert.match(await panel.innerText(),/twice that many/);
   const roles=panel.getByRole("group",{name:"Commander roles"});
   await roles.getByRole("button",{name:"Token multipliers",exact:true}).tap();
   await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
   assert.equal(await roles.getByRole("button",{name:"Token multipliers",exact:true}).getAttribute("aria-pressed"),"true");
   assert(requested.some(q=>q.includes("o:twice")));
   assert.equal(await panel.locator('[data-key="'+rows[0].id+'"]').count(),0);
   const example=panel.locator('[data-key="'+rows[1].id+'"]');
   await example.tap();
   const detail=page.locator(".cdsheet");
   await detail.getByText("Path Fixture Multiplier",{exact:true}).first().waitFor();
   await detail.getByRole("button",{name:"Close card detail"}).tap();
   await detail.waitFor({state:"detached"});
   assert.equal(await roles.getByRole("button",{name:"Token multipliers",exact:true}).getAttribute("aria-pressed"),"true");
   const geo=await panel.evaluate(el=>({width:innerWidth,scroll:document.documentElement.scrollWidth,
     end:el.getBoundingClientRect().right,taps:[...el.querySelectorAll("[aria-pressed]")].map(b=>b.getBoundingClientRect().height)}));
   assert(geo.scroll<=geo.width+1&&geo.end<=geo.width+1&&geo.taps.every(h=>h>=44),JSON.stringify(geo));
   await page.locator('.commander-tabs [data-commander-tab="discover"]').tap();
   await page.locator('[data-commander-strategy="Tokens"]').waitFor();
   await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
   await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
   assert.equal(await page.locator(".commander-pathfinder").count(),0);
   assert.deepEqual(errors,[]);
   console.log("Commander strategy roles, evidence, exact detail return and independent Card Directory PASS");
  }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
