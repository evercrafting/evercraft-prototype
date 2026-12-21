const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const source=require("./fixtures/card-source-quality.json")[0];
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const id=n=>"66f00000-3471-4369-9d68-b264cc0274"+n;
const row=(n,name,values={})=>({...source,id:id(n),oracle_id:id(n+50),name,object:"card",set:"tqa",set_name:"Test catalog",collector_number:String(260+n),legalities:{commander:"legal"},color_identity:[],lang:"en",layout:"normal",type_line:"Artifact",games:["paper"],digital:false,cmc:1,mana_cost:"{1}",oracle_text:"",finishes:["nonfoil","foil"],prices:{usd:"1.25"},released_at:"2025-12-01",...values});
const cards=[row(11,"Aether Test Artifact"),row(12,"Aether Draft Artifact"),row(13,"Aether Off Color",{color_identity:["U"]}),row(14,"Aether Banned Artifact",{legalities:{commander:"banned"}}),row(15,"Aether Preview Artifact",{released_at:"2028-04-09",legalities:{commander:"not_legal"}})];
(async()=>{
 assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(process.env.EVERCRAFT_TEST_URL));const host={base:process.env.EVERCRAFT_TEST_URL,close:async()=>{}};
 const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{for(const width of [320,390,920]){
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const cmd="ghoulcaller-gisa";
  const deck={id:"quickfixture",name:"Quick add QA",kind:"built",cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:95,"arcane-signet":1,"cosmos-elixir":1,"mind-stone":1},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"};
  await useLocalLibrary(ctx,"QA",{decks:{quickfixture:deck,unrelated:{...deck,id:"unrelated",name:"Unrelated"}}});
  await ctx.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.qaClipboard=text}}})});
  await ctx.route(u=>u.origin===new URL(host.base).origin,r=>{const req=r.request(),u=new URL(req.url()),root=process.cwd(),rootUrl=new URL(host.base),p=require("node:path"),fs=require("node:fs");if(req.method()!=="GET"||u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return r.abort();let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";const file=p.resolve(root,name);return file.startsWith(root+p.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort()});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
   const url=new URL(route.request().url());
   if(route.request().method()==="GET"&&host.base.includes("github.io")&&url.href==="https://joinevercraft.com/manifest.webmanifest")return route.continue();
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search")return route.fulfill({json:{object:"list",total_cards:cards.length,has_more:false,data:cards},headers:{"access-control-allow-origin":"*"}});
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/autocomplete")return route.fulfill({json:{object:"catalog",data:cards.map(c=>c.name)},headers:{"access-control-allow-origin":"*"}});
   if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
   return route.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(host.base+"#/list/quickfixture");
  const moveNotice=page.getByRole("region",{name:"EverCraft address"});
  if(host.base.includes("github.io"))await moveNotice.waitFor({state:"visible",timeout:6000}).catch(e=>{if(e.name!=="TimeoutError")throw e;console.log("No real migration invitation appeared after public manifest probe")});
  if(await moveNotice.isVisible()){
    await moveNotice.getByRole("button",{name:"Not now",exact:true}).tap();
    await moveNotice.waitFor({state:"detached"});
    assert(await page.evaluate(()=>Date.now()-Number(localStorage.getItem("evercraft:move:v1:notice-dismissed"))<60000),"Real dismissal persisted");
  }
  const search=page.getByRole("searchbox",{name:"Quick add cards"}),count=page.locator("#subtotal");
  await search.waitFor();assert.equal(await count.textContent(),"99");
  const main=page.locator("#listmain");
  const shot=process.env.EVERCRAFT_QA_SHOTS;
  if(shot)await page.screenshot({path:shot+"/"+engine+"-"+width+(process.env.EVERCRAFT_QA_BASELINE?"-before":"-after")+".png"});
  if(process.env.EVERCRAFT_QA_BASELINE){console.log(engine,width,"baseline",await main.locator("input[type=search]").count(),"search fields");await ctx.close();continue}
  assert.equal(await main.locator("input[type=search]").count(),1);
  assert.equal(await main.getByRole("button",{name:"Advanced Search",exact:true}).count(),0);
  assert.equal(await main.locator("#decklist-cover-rights").isVisible(),false);
  const geometry=()=>main.locator("#decklist-results .gc>.open>.cardimg").evaluateAll(images=>images.map(image=>{
    const r=image.getBoundingClientRect(),tile=image.parentElement.getBoundingClientRect(),dot=image.closest(".gc").querySelector(".ec-card-quick-trigger").getBoundingClientRect();
    return {w:r.width,h:r.height,tw:tile.width,th:tile.height,fit:getComputedStyle(image).objectFit,radius:getComputedStyle(image).borderRadius,dx:tile.right-dot.right,dy:tile.bottom-dot.bottom,x:r.x,y:r.y};
  }));
  const verifyGeometry=rows=>{
    assert(rows.length>=4);
    for(const r of rows){
      assert(Math.abs(r.w-rows[0].w)<1&&Math.abs(r.h-rows[0].h)<1,JSON.stringify(rows));
      assert(Math.abs(r.w/r.h-146/204)<.015&&Math.abs(r.w-r.tw)<1&&Math.abs(r.h-r.th)<1);
      assert.equal(r.fit,"contain");assert.equal(r.radius,rows[0].radius);
      assert(Math.abs(r.dx-rows[0].dx)<1&&Math.abs(r.dy-rows[0].dy)<1);
    }
  };
  verifyGeometry(await geometry());
  // Decode distinct intrinsic aspect ratios, then verify independent and identical slots.
  await main.locator("#decklist-results .gc>.open>.cardimg").evaluateAll(async images=>{
    for(const [i,img] of images.entries()){
      const w=[488,480,672,430][i%4],h=[680,640,936,720][i%4];
      img.removeAttribute("srcset");img.removeAttribute("sizes");
      img.src="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="#58646d" /></svg>');
      await img.decode();
    }
  });
  verifyGeometry(await geometry());
  await page.reload();await search.waitFor();
  const mode=main.getByRole("combobox",{name:"Search mode"});
  assert.equal(await mode.inputValue(),"add");
  const initialCount=await main.locator("#decklist-results .gc").count();
  await mode.selectOption("find");
  const find=main.getByRole("searchbox",{name:"Find in Deck"});
  await find.fill("Arcane Signet");
  assert.equal(await main.locator("#decklist-results .gc").count(),1);
  assert.equal(await main.locator("#g-arcane-signet").count(),1);
  assert.equal(await main.locator("#deck-quick-results").isVisible(),false);
  await mode.selectOption("add");
  assert.equal(await main.locator("#decklist-results .gc").count(),initialCount);
  assert.equal(await search.inputValue(),"");
  const baseline=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  await search.fill("Aether Test");
  const add=page.getByRole("button",{name:"Quick add Aether Test Artifact",exact:true});
  await add.waitFor();
  const controlPaint=await page.locator("#deck-quick-results").evaluate(el=>{const cs=n=>getComputedStyle(n),rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}},li=el.querySelectorAll("li"),p=el.querySelector(".deck-quick-preview"),plus=el.querySelector(".deck-quick-plus"),status=el.querySelector(".deck-quick-status"),mode=document.querySelector(".decklist-unified-search select"),panel=cs(el);return {panel:rect(el),border:panel.borderTopColor,background:panel.backgroundColor,rowRule:li[1]?cs(li[1]).borderTopColor:null,statusRule:status?cs(status).borderBottomColor:null,preview:rect(p),plus:rect(plus),plusPaint:cs(plus).backgroundColor,plusBorder:cs(plus).borderTopColor,mode:mode?{width:rect(mode).w,height:rect(mode).h,rule:cs(mode).borderInlineStartColor}:null, art:rect(p.querySelector("img")),overflow:document.documentElement.scrollWidth>innerWidth}});
  console.log("actual quick results",engine,width,JSON.stringify(controlPaint));
  assert(controlPaint.preview.h>=44 && controlPaint.plus.h>=44 && controlPaint.plus.w>=44 && !controlPaint.overflow);
  assert.equal(controlPaint.art.w,36);assert.equal(controlPaint.art.h,50);
  assert.equal(controlPaint.border,"rgba(0, 0, 0, 0)");assert.equal(controlPaint.rowRule,"rgba(0, 0, 0, 0)");assert.equal(controlPaint.statusRule,"rgba(0, 0, 0, 0)");
  assert.equal(controlPaint.background,"rgb(39, 40, 42)");assert.equal(controlPaint.plusPaint,"rgb(56, 57, 59)");assert.equal(controlPaint.plusBorder,"rgba(0, 0, 0, 0)");assert.equal(controlPaint.mode.rule,"rgba(0, 0, 0, 0)");assert.equal(controlPaint.panel.h,370);
  if(shot)await page.screenshot({path:shot+"/"+engine+"-"+width+"-quick-results.png"});
  assert.equal(await page.getByRole("button",{name:"Quick add Aether Off Color",exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole("button",{name:"Quick add Aether Banned Artifact",exact:true}).isDisabled(),true);
  const result=page.getByRole("button",{name:"Preview Aether Test Artifact",exact:true});
  assert(await result.locator("img").count());
  await result.tap();await page.locator(".lb").waitFor();
  await page.keyboard.press("Escape");await page.locator(".lb").waitFor({state:"detached"});
  assert.equal(await search.inputValue(),"Aether Test");
  await add.tap();
  await page.waitForFunction(()=>document.querySelector("#subtotal")?.textContent==="100");
  assert.equal(await search.inputValue(),"Aether Test");
  assert(await add.isDisabled());
  assert(await result.getByText("In deck",{exact:true}).isVisible());
  const second=page.getByRole("button",{name:"Quick add Aether Draft Artifact",exact:true});
  await second.tap();await page.waitForFunction(()=>document.querySelector("#subtotal")?.textContent==="101");
  assert.equal(await page.getByRole("button",{name:"Quick add Aether Draft Artifact",exact:true}).isDisabled(),true);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks),baseline,"quick add only edits the draft");
  await search.fill("");
  const buttons=await page.locator("#decklist-jumpbar").evaluate(bar=>{
   const rail=bar.querySelector("#jump").getBoundingClientRect(),button=bar.querySelector(".decklist-options").getBoundingClientRect();
   return {delta:Math.abs(rail.top+rail.height/2-button.top-button.height/2),w:button.width,h:button.height};
  });
  assert(buttons.delta<1&&buttons.w>=44&&buttons.h>=44,"centered and 44px filter");
  await page.locator("#listmain").evaluate(el=>el.scrollTop=el.scrollHeight);
  const railPosition=await page.locator("#decklist-jumpbar").evaluate(b=>getComputedStyle(b).position);
  assert.equal(railPosition,"relative","category rail must scroll away");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator("#listmain").evaluate(el=>el.scrollTop=0);
  await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
  const options=page.getByRole("dialog",{name:"Decklist options"});
  await options.getByText("Artwork & credits",{exact:true}).tap();
  const credits=options.locator('.decklist-credit-panel a[href="./privacy.html#artwork-credits"]');
  assert(await credits.isVisible());assert.match((await credits.innerText()).trim(),/^Legal & credits$/i);
  assert(await options.locator(".decklist-credit-panel").isVisible());
  await options.getByRole("button",{name:"Advanced Search",exact:true}).tap();
  await page.getByRole("dialog",{name:"Add cards"}).waitFor();
  await page.getByRole("button",{name:"Back to decklist"}).tap();
  await page.getByRole("dialog",{name:"Add cards"}).waitFor({state:"detached"});
  // Leave fixture edits unsaved; test diagnostics on independent page.
  const diagnostics=await ctx.newPage();diagnostics.on("pageerror",e=>errors.push(e.message));
  await diagnostics.goto(host.base+"#/settings/about");
  await diagnostics.getByText("Version 5.0",{exact:true}).waitFor();
  assert.match(await diagnostics.locator(".settings-build-label").textContent(),/^Build [a-f0-9]{8} · Dec\s20,\s2026$/);
  await diagnostics.getByRole("button",{name:"Copy Diagnostics"}).tap();
  await diagnostics.waitForFunction(()=>window.qaClipboard?.includes("Active worker:"));
  const report=await diagnostics.evaluate(()=>window.qaClipboard);
  assert.match(report,/App build: .*diagnostics1/);assert.doesNotMatch(report,/Quick add QA|unrelated|Aether/);
  await diagnostics.goto(host.base+"privacy.html");
  assert(await diagnostics.locator(".legal-brand img[src*='-red.svg']").isVisible());
  assert(await diagnostics.getByRole("heading",{name:"Legal & Credits"}).isVisible());
  await diagnostics.close();
  assert.deepEqual(errors,[]);
  console.log(engine,width,"inline search, preview, consecutive draft adds, duplicate/off-color/banned safeguards, filter alignment, nonsticky rail, advanced entry, diagnostics and privacy branding PASS");
  await ctx.close();
 }}finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
