const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const bundled=require("../../feed5.json");
const template=require("../fixtures/card-directory-live-releases.json").previews[0];
const uuid=(prefix,i)=>prefix+"-1111-4111-8111-"+String(i).padStart(12,"0");
const previews=Array.from({length:112},(_,i)=>{
 const upcoming=i>=56,oid=uuid("aaaaaaaa",i+1),sid=uuid("bbbbbbbb",i+1);
 const name=(upcoming?"Upcoming QA ":"Released QA ")+String(i+1).padStart(3,"0");
 return {...template,id:"preview:"+oid,released:upcoming?"2026-12-22":"2026-12-20",pv:{previewed_at:"2026-12-19"},
  set:{code:"qa",name:"Directory QA"},card:{...template.card,n:name,s:name.toLowerCase().replaceAll(" ","-"),oid,sid,cn:String(i+1),reprint:false}};
});
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify({...bundled,previews}):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block"});
  await useLocalLibrary(ctx,"See all QA",{prefs:{cxView:"released",cxFits:false,printingsFits:false}});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
   if(new URL(r.request().url()).hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp"});
   return r.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-21T18:00:00Z"));
  await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
  const grid=page.locator('#directory-panel [data-release-group="directory"]');
  const names=()=>grid.locator(".directory-card").evaluateAll(cards=>cards.map(card=>({key:card.dataset.directoryExact,name:card.querySelector(".directory-card-name b")?.textContent||card.querySelector(".fr-t b")?.textContent})));
  for(const title of ["Recently Released","Upcoming Cards"]){
   const tab=page.getByRole("tab",{name:title,exact:true});
   if(await tab.getAttribute("aria-selected")!=="true")await tab.tap();
   const seeAll=page.getByRole("button",{name:"See all",exact:true});await seeAll.waitFor({timeout:20000});
   const before=await names();
   const position=await page.locator(".directory-page").evaluate(e=>({scrollTop:e.scrollTop,scrollHeight:e.scrollHeight,viewport:e.clientHeight}));
   assert.equal(before.length,12,title+" fresh preview count; "+JSON.stringify(position));
   assert(before.every(c=>c.name.startsWith(title==="Recently Released"?"Released QA ":"Upcoming QA ")));
   // Retain the exact same first page and selected category, rather than
   // navigating to the unrelated analyzed-deck recommendations route.
   await seeAll.tap();
   await page.waitForFunction(()=>document.querySelectorAll('#directory-panel [data-release-group="directory"] .directory-card').length>=48);
   assert.equal(new URL(page.url()).hash,"#/cards");
   assert.equal(await tab.getAttribute("aria-selected"),"true");
   assert.equal(await page.locator("#directory-panel .directory-heading").innerText(),title);
   assert.deepEqual((await names()).slice(0,before.length),before);
   assert.equal(await seeAll.count(),0,"expanded category no longer repeats See all");
   // Real scroll sentinel owns the rest: no separate empty page.
   await page.locator(".directory-page").evaluate(e=>e.scrollTop=e.scrollHeight);
   await page.waitForFunction(()=>document.querySelectorAll('#directory-panel [data-release-group="directory"] .directory-card').length===56);
   const all=await names();assert.equal(new Set(all.map(c=>c.key)).size,56);
   assert.deepEqual(all.slice(0,before.length),before);
   assert.equal(await page.locator(".magic-screen").count(),0);
  }
  assert.deepEqual(errors,[]);await ctx.close();
  console.log("PASS",wk?"webkit":"chromium","Recently Released and Upcoming See all stay in the exact directory and scroll complete");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
