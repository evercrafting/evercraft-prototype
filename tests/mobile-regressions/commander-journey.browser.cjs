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
 make("Path Fixture Ineligible",4,"Create a token.","banned"),
 make("Path Fixture Engine Two",5,"Whenever you attack, create two white Soldier creature tokens."),
 make("Path Fixture Engine Three",6,"When this creature enters, create a white creature token.")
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
    const origin=new URL(host.base).origin;
    if(URLValue.origin===origin)return route.continue();
    const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
    if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(payload)return route.fulfill({body:payload,contentType:URLValue.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
    if(URLValue.hostname==="api.scryfall.com"&&URLValue.pathname==="/cards/search"){
     const q=URLValue.searchParams.get("q")||"";requested.push(q);
     return route.fulfill({json:{data:rows,has_more:false},headers});
    }
    if(URLValue.hostname==="api.scryfall.com"&&URLValue.pathname.startsWith("/cards/")){
     const raw=rows.find(card=>URLValue.pathname==="/cards/"+card.id);
     if(raw)return route.fulfill({json:raw,headers});
    }
    if(URLValue.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
    return route.fulfill({status:404,contentType:"application/json",body:"{}",headers});
   });
   const page=await context.newPage(),errors=[],failed=[];page.on("pageerror",e=>errors.push(e.message));
   page.on("requestfailed",request=>{if(request.url().includes("api.scryfall.com"))failed.push([request.url(),request.failure()?.errorText])});
   page.setDefaultTimeout(30000);
   await page.goto(host.base+"#/cards/commanders",{waitUntil:"domcontentloaded"});
   const panel=page.locator(".commander-journey");
   // Capture the actual mobile render of these deterministic synthetic QA rows.
   // These screenshots validate layout, not real artwork identity.
   async function visual(name){
    await page.evaluate(()=>document.fonts.ready);
    const image=await page.screenshot({type:"jpeg",quality:48});
    const chunks=image.toString("base64").match(/.{1,3500}/g);
    chunks.forEach((data,i)=>console.log("COMMANDER_JOURNEY_VISUAL "+name+" "+(wk?"webkit":"chromium")+" "+i+"/"+chunks.length+" "+data));
   }
   await panel.getByRole("heading",{name:"Find your commander",exact:true}).waitFor();
   try{await panel.getByRole("heading",{name:"Create your army",exact:true}).waitFor();}
   catch(error){console.error("Commander journey fixture evidence",JSON.stringify({requested,failed,errors,panel:await panel.innerText().catch(()=>"")}));throw error;}
   await panel.getByRole("heading",{name:"Multiply your tokens",exact:true}).waitFor();
   await panel.getByRole("heading",{name:"Get rewarded for tokens",exact:true}).waitFor();
   assert.equal(await panel.getByText("Path Fixture Ineligible",{exact:true}).count(),0);
   await panel.getByRole("heading",{name:"Other token engines",exact:true}).waitFor();
   assert.equal(await panel.locator('.journey-art img[src*="/art_crop/"]').count(),5);
   const firstScreen=await page.evaluate(()=>{const banner=document.querySelector('.directory-hero'),feature=document.querySelector('.journey-art-hero'),dock=document.querySelector('#dock');return {banner:banner.getBoundingClientRect().height,art:feature.getBoundingClientRect().toJSON(),dock:dock?.getBoundingClientRect().top||innerHeight,width:innerWidth}});
   assert(firstScreen.banner<=70&&firstScreen.art.top>=0&&firstScreen.art.bottom<=firstScreen.dock,JSON.stringify(firstScreen));
   assert(await panel.locator('.journey-art-hero').first().evaluate(el=>{const b=el.getBoundingClientRect();return b.width>b.height&&b.width<=innerWidth&&getComputedStyle(el).overflow==="hidden"}));
   await visual("paths");
   await panel.getByRole("button",{name:"Save Path Fixture Maker to shortlist"}).tap();
   await panel.getByRole("button",{name:"Save Path Fixture Multiplier to shortlist"}).tap();
   await panel.getByRole("button",{name:"Compare shortlist"}).tap();
   await panel.getByRole("heading",{name:"Your shortlist"}).waitFor();
   await panel.getByRole("heading",{name:"What changes between them"}).waitFor();
   assert.equal(await page.locator(".archive-masthead").isVisible(),false,"search must not appear under the shortlist");
   assert.equal(await panel.getByRole("button",{name:/Build a deck with/}).count(),2);
   await visual("shortlist");
   await page.reload({waitUntil:"domcontentloaded"});
   await panel.getByRole("heading",{name:"Find your commander",exact:true}).waitFor();
   await panel.getByRole("button",{name:"Compare shortlist"}).tap();
   await panel.getByRole("button",{name:"Build a deck with Path Fixture Maker"}).waitFor();
   await panel.getByRole("button",{name:"Build a deck with Path Fixture Multiplier"}).waitFor();
   await panel.getByRole("button",{name:"Continue discovery"}).last().tap();
   await panel.getByRole("button",{name:"Doublers",exact:true}).tap();
   await panel.getByRole("heading",{name:"Multiply your tokens",exact:true}).waitFor();
   assert.equal(await panel.getByRole("heading",{name:"Create your army",exact:true}).count(),0);
   await panel.getByRole("button",{name:"Explore Path Fixture Multiplier"}).tap();
   const detail=page.locator(".cdsheet");
   await detail.getByText("Path Fixture Multiplier",{exact:true}).first().waitFor();
   await detail.getByRole("button",{name:"Close card detail"}).tap();
   await detail.waitFor({state:"detached"});
   assert.equal(await panel.getByRole("button",{name:"Doublers",exact:true}).getAttribute("aria-pressed"),"true");
   const geo=await panel.evaluate(el=>({width:innerWidth,scroll:document.documentElement.scrollWidth,end:el.getBoundingClientRect().right,taps:[...el.querySelectorAll("[aria-pressed]")].map(b=>b.getBoundingClientRect().height)}));
   assert(geo.scroll<=geo.width+1&&geo.end<=geo.width+1&&geo.taps.every(h=>h>=44),JSON.stringify(geo));
   await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
   await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
   assert.equal(await page.locator(".commander-journey").count(),0);
   assert.deepEqual(errors,[]);
   console.log("Commander journey role panels, actual-art crops, shortlist and card-view regression PASS");
  }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

