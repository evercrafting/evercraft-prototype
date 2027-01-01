// A 403 from unauthenticated api.github.com must not drop Game Changer badges once this browser has verified the Commander policy.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./local-home-screen.cjs");
const {commanderBrowserFixture}=require("./commander-policy-browser.cjs");
const {checkReleaseGap,previousShellIndex,observePolicy,settledPolicy}=require("./game-changer-policy-release-gap.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const GC=["drannith-magistrate","the-one-ring"];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:observePolicy});
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const cards={"gandalf-the-white":1,plains:92,"drannith-magistrate":1,"the-one-ring":1,"sol-ring":1,"soul-warden":1};
  const deck={id:"gandalf",name:"Gandalf",cmd:["gandalf-the-white"],cards,pr:{},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[]};
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await useLocalLibrary(ctx,"GC rate limit QA",{decks:{gandalf:deck}});
  const fixture=await commanderBrowserFixture();
  let blocked=false,pendingSeal=false;
  const previousIndex=previousShellIndex();
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(blocked&&url.hostname==="api.github.com")return route.fulfill({status:403,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({message:"API rate limit exceeded"})});
   const body=fixture.routes.get(url.href);
   if(body)return route.fulfill({body:pendingSeal&&url.hostname==="raw.githubusercontent.com"&&url.pathname.endsWith("/index.html")?previousIndex:body,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
   if(url.protocol==="https:"&&url.origin!==new URL(host.base).origin){try{const res=await fetch(url.href,{headers:{"user-agent":"EverCraftQA/1.0"}});return route.fulfill({status:res.status,headers:{"content-type":res.headers.get("content-type")||"application/octet-stream","access-control-allow-origin":"*"},body:Buffer.from(await res.arrayBuffer())});}catch{return route.abort();}}
   return route.continue();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
  const badged=()=>page.evaluate(()=>[...document.querySelectorAll('#decklist-results .gc')].filter(g=>g.querySelector('.ec-card-grid-gc')).map(g=>g.id.replace('g-','')));
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:30000});
  await page.waitForFunction(()=>!!localStorage.getItem("evercraft:commander-policy:last-verified:v1"),null,{timeout:10000});
  const verified=await page.evaluate(()=>localStorage.getItem("evercraft:commander-policy:last-verified:v1"));
  let list=await badged();
  for(const s of GC)assert.ok(list.includes(s),"badge after verified load: "+s+" "+JSON.stringify(list));

  blocked=true;
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
  await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:20000});
  list=await badged();
  for(const s of GC)assert.ok(list.includes(s),"badge kept after api.github.com 403: "+s+" "+JSON.stringify(list));
  await page.locator("#g-drannith-magistrate button.open").click();
  await page.waitForFunction(()=>/Game Changer/.test(document.querySelector(".viewer")?.innerText||""),null,{timeout:10000});
  const viewer=await page.evaluate(()=>document.querySelector(".viewer")?.innerText.replace(/\s+/g," ")||"");
  assert.match(viewer,/Game Changer/,"viewer Game Changer pill kept after 403: "+viewer.slice(0,200));

  // Without a previously verified policy, the 403 still leaves the badges unavailable (no unverified fallback).
  await page.evaluate(()=>localStorage.removeItem("evercraft:commander-policy:last-verified:v1"));
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
  assert.notEqual((await settledPolicy(page)).status,"current","no policy without a previously verified copy");
  assert.equal(await page.locator("#decklist-results .ec-card-grid-gc").count(),0,"no badges without a previously verified policy");
  assert.deepEqual(errors,[],"page errors");
  console.log("PASS",wk?"webkit":"chromium","Game Changer badges survive api.github.com 403 after a verified policy load");
  blocked=false;
  await checkReleaseGap({page,host,verified,badged,setPendingSeal:value=>{pendingSeal=value;}});
  assert.deepEqual(errors,[],"page errors");
 } finally { await browser.close(); await host.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
