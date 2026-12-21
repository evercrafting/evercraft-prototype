const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const source=require("./fixtures/card-source-quality.json")[0];
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const row=(i,name)=>({...source,id:"12345678-1234-4123-8123-12345678900"+i,oracle_id:"23456789-1234-4123-8123-12345678900"+i,name,set:"tqa",collector_number:String(i),type_line:"Artifact",legalities:{commander:"legal"},color_identity:[],games:["paper"],lang:"en",cmc:1,mana_cost:"{1}",finishes:["nonfoil"],released_at:"2025-01-01"});
const cards=[row(1,"Zypher Test Artifact"),row(2,"Zypher Test Charm"),row(3,"Zypher Test Token"),row(4,"Zypher Test Ring")];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const live=process.env.EVERCRAFT_TEST_URL;
 if(live)assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(live));
 const host=live?{base:live,close:async()=>{}}:await serveHomeScreen(()=>process.cwd());
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{for(const width of [320,390,768,1280]){
  const ctx=await browser.newContext({...(width>=768?devices[engine==="webkit"?"Desktop Safari":"Desktop Chrome"]:devices[engine==="webkit"?"iPhone 13":"Pixel 7"]),viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const cmd="ghoulcaller-gisa",deck={id:"stability",name:"Synthetic stability",kind:"built",cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:95,"arcane-signet":1,"cosmos-elixir":1,"mind-stone":1},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"};
  await useLocalLibrary(ctx,"QA",{decks:{stability:deck}});
  if(width<=390)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
  const arrivals=new Set();
  await ctx.route("**/*",async route=>{
   const req=route.request();if(!["GET","HEAD"].includes(req.method()))return route.abort();
   const url=new URL(req.url()),origin=new URL(host.base);
   if(url.origin===origin.origin&&url.pathname.startsWith(origin.pathname))return route.continue();
   const q=(url.searchParams.get("q")||"").toLowerCase();
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
    arrivals.add(q);
    await pause(q.startsWith("zypher test charm")?30:q.startsWith("zypher test ring")?900:250);
    const term=q.replace(/ game:paper.*/,"");
    try{return await route.fulfill({json:{object:"list",total_cards:4,has_more:false,data:cards.filter(card=>card.name.toLowerCase().includes(term))},headers:{"access-control-allow-origin":"*"}})}catch{return}
   }
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/autocomplete")return route.fulfill({json:{object:"catalog",data:[]},headers:{"access-control-allow-origin":"*"}});
   if(url.hostname==="cards.scryfall.io"){await pause(350);try{return await route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"})}catch{return}}
   return route.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(14000);
  await p.goto(host.base+"#/list/stability");
  const input=p.getByRole("searchbox",{name:"Quick add cards"}),panel=p.locator("#deck-quick-results");
  await input.waitFor();await input.focus();
  const sample=()=>p.evaluate(()=>{
   const main=document.querySelector("#listmain"),field=document.querySelector("#deck-quick-query"),panel=document.querySelector("#deck-quick-results");
   const rect=el=>{const r=el.getBoundingClientRect();return {y:r.y,h:r.height,w:r.width}};
   return {deck:rect(document.querySelector("#decklist-jumpbar")),field:rect(field),panel:rect(panel),scroll:main.scrollTop,focus:document.activeElement===field,hidden:panel.hidden,value:field.value,caret:field.selectionStart};
  });
  const shot=async name=>{if(process.env.EVERCRAFT_STABILITY_SHOTS){require("node:fs").mkdirSync(process.env.EVERCRAFT_STABILITY_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.EVERCRAFT_STABILITY_SHOTS,engine+"-"+width+"-"+name+".png")})}};
  const chrome=await p.evaluate(()=>{
    const style=s=>getComputedStyle(document.querySelector(s));
    const border=s=>style(s).borderBottomColor;
    const background=s=>style(s).backgroundColor;
    const buttons=[...document.querySelectorAll("#jump button")];
    return {chrome:border("#listchrome"),rail:border("#decklist-jumpbar"),section:style("#listmain .dsec-h").borderTopColor,search:style("#listmain .decklist-find").borderTopColor,scan:style("#listmain .deck-scan-trigger").borderTopColor,
      canvas:background("#listmain"),masthead:background("#listchrome"),browse:background("#listmain .decklist-browse"),railBg:background("#decklist-jumpbar"),active:buttons.some(b=>b.classList.contains("on")&&getComputedStyle(b,"::after").height==="2px")};
  });
  for(const key of ["chrome","rail","section","search","scan"])assert.equal(chrome[key],"rgba(0, 0, 0, 0)",key+" decorative stroke");
  for(const key of ["masthead","browse","railBg"])assert.equal(chrome[key],chrome.canvas,key+" seamless graphite");
  assert(chrome.active,"active section remains identifiable");
  const start=await sample();
  const expectStable=(next,anchor,window)=>{
    assert.equal(next.hidden,false);assert.equal(next.focus,true);
    assert(Math.abs(next.deck.y-anchor.deck.y)<1&&Math.abs(next.field.y-anchor.field.y)<1&&Math.abs(next.scroll-anchor.scroll)<1,JSON.stringify({next,anchor}));
    if(window)assert(Math.abs(next.panel.h-window.h)<1&&Math.abs(next.panel.y-window.y)<1&&Math.abs(next.panel.w-window.w)<1,JSON.stringify({next,window}));
  };
  await input.fill("Z");let first=await sample();expectStable(first,start);
  await input.fill("Zypher");await p.getByRole("button",{name:"Preview Zypher Test Artifact",exact:true}).waitFor();
  let loaded=await sample();expectStable(loaded,start,first.panel);
  const paint=await panel.evaluate(el=>{
    const s=node=>getComputedStyle(node);
    return {edge:s(el).borderTopColor,header:s(el.querySelector(".deck-quick-status")).borderBottomColor,row:s(el.querySelector("li+li")).borderTopColor,button:s(el.querySelector(".deck-quick-plus")).borderTopColor,fill:s(el).backgroundColor,shadow:s(el).boxShadow};
  });
  for(const key of ["edge","header","row","button"])assert.equal(paint[key],"rgba(0, 0, 0, 0)",key+" decorative stroke");
  assert.equal(paint.fill,"rgb(39, 40, 42)");assert.notEqual(paint.shadow,"none");
  await shot("results");
  await pause(450);expectStable(await sample(),start,first.panel);
  const rowNode=await p.getByRole("button",{name:"Preview Zypher Test Artifact",exact:true}).elementHandle();
  await input.press("End");await input.press("Space");await input.pressSequentially("T",{delay:10});
  let pending=await sample();expectStable(pending,start,first.panel);
  assert.equal(pending.caret,pending.value.length);
  // The matching previous result remains usable during the debounced network gap.
  assert(await p.getByRole("button",{name:"Preview Zypher Test Artifact",exact:true}).isVisible());
  assert(await rowNode.evaluate(node=>node.isConnected),"identical matching rows must not be remounted");await shot("pending");
  await input.fill("Zypher Test Ring");
  for(let i=0;i<60&&![...arrivals].some(q=>q.startsWith("zypher test ring"));i++)await pause(40);
  assert([...arrivals].some(q=>q.startsWith("zypher test ring")),"the delayed older request actually began");
  await input.fill("Zypher Test Charm");
  await p.getByRole("button",{name:"Preview Zypher Test Charm",exact:true}).waitFor();
  await pause(1150);
  expectStable(await sample(),start,first.panel);
  assert.equal(await p.getByRole("button",{name:"Preview Zypher Test Ring",exact:true}).count(),0,"old response must not replace latest");
  await input.fill("Zypher Nothing");
  await p.getByText("No matching cards.",{exact:true}).waitFor();
  assert.equal(await p.getByText("No matching cards.",{exact:true}).count(),1,"do not duplicate status and empty copy");
  expectStable(await sample(),start,first.panel);await shot("empty");
  await input.fill("Z");expectStable(await sample(),start,first.panel);
  await input.fill("");await input.pressSequentially("sephi",{delay:12});expectStable(await sample(),start,first.panel);
  await input.press("Backspace");assert.equal(await input.inputValue(),"seph");expectStable(await sample(),start,first.panel);
  await input.fill("");assert(await panel.isHidden());
  const end=await sample();assert(Math.abs(end.deck.y-start.deck.y)<1&&Math.abs(end.scroll-start.scroll)<1);
  // Simulate a shortened visual viewport without claiming a physical keyboard pass.
  const keyboardBottom=await input.evaluate(el=>Math.min(innerHeight-70,Math.max(500,el.getBoundingClientRect().bottom+180)));
  await p.evaluate(bottom=>{Object.defineProperty(window.visualViewport,"height",{configurable:true,get:()=>bottom});window.visualViewport.dispatchEvent(new Event("resize"))},keyboardBottom);
  await input.fill("Zypher");
  await p.getByRole("button",{name:"Preview Zypher Test Artifact",exact:true}).waitFor();
  const clipped=await panel.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,hit:!!document.elementFromPoint(el.getBoundingClientRect().left+20,el.getBoundingClientRect().top+45)?.closest("#deck-quick-results")}));
  assert(clipped.bottom<=keyboardBottom&&clipped.hit,JSON.stringify(clipped));
  assert(await input.evaluate(el=>document.activeElement===el));await shot("keyboard");
  await p.goto(host.base+"#/decks");
  const library=p.locator(".decks-screen"),librarySearch=library.locator(".library-search");
  await librarySearch.waitFor();
  const cover=library.locator(".library-cover").first();
  await cover.waitFor();
  assert.deepEqual(await cover.evaluate(el=>{const s=getComputedStyle(el);return [s.getPropertyValue("--line").trim(),s.getPropertyValue("--line2").trim(),s.getPropertyValue("--ec-control-border").trim().replace(/\s/g,"")]}),["#333d47","#333d47","rgba(157,168,179,.24)"],"Intentional deck-cover identity treatment remains independent");
  assert.deepEqual(await librarySearch.evaluate(el=>{const s=getComputedStyle(el);return [s.borderTopColor,s.backgroundColor]}),["rgba(0, 0, 0, 0)","rgb(41, 42, 44)"],"Library shares approved tonal search paint");
  await shot("library");
  console.log(engine,width,"continuous panel, retained matching row, latest-response wins, empty/clear, unchanged deck, keyboard-sized viewport and protected deck-cover identity and tonal Library PASS");
  // All assertions are complete. Context closure owns cancellation of pending mock routes.
  await ctx.close();
 }}finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
