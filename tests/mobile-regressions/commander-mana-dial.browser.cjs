const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const card=(i,name,colors,text)=>({
 name,id:"88888888-8888-4888-8888-"+String(i).padStart(12,"0"),
 oracle_id:"99999999-9999-4999-8999-"+String(i).padStart(12,"0"),type_line:"Legendary Creature — Human",
 oracle_text:text,color_identity:colors,cmc:3,mana_cost:"{3}",legalities:{commander:"legal"},set:"qa",collector_number:String(i),
 released_at:"2024-01-01",finishes:["nonfoil"],prices:{usd:"0.25"},lang:"en",rarity:"rare",games:["paper"],layout:"normal",power:"2",toughness:"2"
});
const rows=[card(1,"Dial Fixture Exact",["W","B"],"Whenever you attack, draw a card."),
 card(2,"Dial Fixture Extra",["W","U","B"],"Whenever you attack, draw a card."),
 card(3,"Dial Fixture Colorless",[],"Flying")];
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const fixture=await commanderBrowserFixture();
  for(const [width,reducedMotion] of [[320,"reduce"],[390,"reduce"],[430,"reduce"],[390,"no-preference"]]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion});
   try{
    await useLocalLibrary(context,"Commander dial synthetic QA");
    const requests=[],errors=[],origin=new URL(server.base).origin;
    await context.route("**/*",route=>{
     const u=new URL(route.request().url());
     if(u.origin===origin)return route.continue();
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     const payload=fixture.routes.get(u.href);
     if(payload)return route.fulfill({body:payload,contentType:u.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){requests.push(u.searchParams.get("q"));return route.fulfill({headers,json:{data:rows,has_more:false}});}
     if(u.hostname==="api.scryfall.com"&&u.pathname.startsWith("/cards/")){
      const item=rows.find(row=>u.pathname==="/cards/"+row.id);if(item)return route.fulfill({headers,json:item});
     }
     if(u.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
     return route.fulfill({status:404,headers,json:{}});
    });
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
    const dial=page.locator(".commander-mana-dial"),panel=page.locator("#cres");
    await dial.waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert.equal(await dial.locator("[data-dial-color]").count(),6);
    await dial.evaluate(el=>{window.__qaCommanderDial=el;});
    assert.equal(await page.locator("[data-commander-identity]").count(),0);
    const geometry=await dial.evaluate(el=>({width:innerWidth,right:el.getBoundingClientRect().right,search:document.querySelector("#cq").getBoundingClientRect().top,dial:el.getBoundingClientRect().top,targets:[...el.querySelectorAll("button")].map(b=>[b.offsetWidth,b.offsetHeight]),overflow:document.documentElement.scrollWidth>innerWidth+1}));
    assert(geometry.right<=geometry.width+1&&!geometry.overflow&&geometry.search<geometry.dial&&geometry.targets.every(([w,h])=>w>=44&&h>=44),JSON.stringify(geometry));
    await dial.getByRole("button",{name:"White",exact:true}).tap();
    await dial.getByRole("button",{name:"Black",exact:true}).tap();
    await dial.getByRole("button",{name:"Exact identity",exact:true}).tap();
    await panel.getByText("Dial Fixture Exact",{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert.equal(await panel.getByText("Dial Fixture Extra",{exact:true}).count(),0);
    assert(requests.some(q=>q.includes("id=wb")));
    assert.equal(await dial.getByRole("button",{name:"Black",exact:true}).getAttribute("aria-pressed"),"true");
    const retained=await dial.evaluate(el=>({same:el===window.__qaCommanderDial,right:el.getBoundingClientRect().right}));
    assert(retained.same&&Math.abs(retained.right-geometry.right)<1,"Mana dial remounted or shifted during result refresh");
    await dial.getByRole("button",{name:"Contains",exact:true}).tap();
    await panel.getByText("Dial Fixture Extra",{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert(requests.some(q=>q.includes("id>=wb")));
    await dial.getByRole("button",{name:"Colorless",exact:true}).tap();
    await panel.getByText("Dial Fixture Colorless",{exact:true}).waitFor();
    assert.equal(await dial.getByRole("button",{name:"White",exact:true}).getAttribute("aria-pressed"),"false");
    await dial.getByRole("button",{name:"Reset",exact:true}).tap();
    await page.locator("#cq").fill("draw a card");
    await panel.getByText("Dial Fixture Extra",{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    assert(requests.some(q=>q.includes('o:"draw a card"')));
    assert.equal(await panel.getByText("Dial Fixture Colorless",{exact:true}).count(),0);
    await page.getByRole("button",{name:/^Advanced filters/}).tap();
    assert.equal(await page.locator(".directory-filter-form [name=colorPip]").count(),0);
    await page.locator(".directory-filter-sheet").getByRole("button",{name:"Close",exact:true}).tap();
    await page.locator(".directory-filter-sheet").waitFor({state:"hidden"});
    await page.locator("#cq").fill("");
    await panel.getByRole("button",{name:"Save Dial Fixture Exact to shortlist"}).tap();
    await panel.getByRole("button",{name:"Compare shortlist"}).tap();
    await panel.getByRole("heading",{name:"Your shortlist",exact:true}).waitFor();
    assert.equal(await dial.isVisible(),false);
    await page.reload({waitUntil:"domcontentloaded"});
    await panel.getByRole("button",{name:"Compare shortlist"}).tap();
    await panel.getByRole("button",{name:"Build a deck with Dial Fixture Exact"}).waitFor();
    await page.goto(server.base+"#/cards");
    await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
    assert.equal(await dial.count(),0);
    assert.deepEqual(errors,[]);
    console.log((wk?"webkit":"chromium")+" "+width+" "+reducedMotion+" Commander mana dial, exact/contains, search and shortlist PASS");
   }finally{await context.unrouteAll({behavior:"wait"});await context.close();}
  }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
