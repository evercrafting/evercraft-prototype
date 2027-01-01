// After an app release the published Commander seal still names the previous Pages revision until renewal.
// Game Changer badges must keep showing from the policy verified before, unless the stored policy was tampered.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./local-home-screen.cjs");
const {commanderBrowserFixture}=require("./commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const GC=["drannith-magistrate","the-one-ring"];
const KEY="evercraft:commander-policy:last-verified:v1";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const cards={"gandalf-the-white":1,plains:92,"drannith-magistrate":1,"the-one-ring":1,"sol-ring":1,"soul-warden":1};
  const deck={id:"gandalf",name:"Gandalf",cmd:["gandalf-the-white"],cards,pr:{},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[]};
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await useLocalLibrary(ctx,"GC release gap QA",{decks:{gandalf:deck}});
  const fixture=await commanderBrowserFixture();
  const html=readFileSync(join(__dirname,"../..","index.html"),"utf8");
  const shellVersion=html.match(/<meta name="evercraft-shell-version" content="([^"]+)">/)[1];
  const appPin=html.match(/app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)/)[1];
  const previousIndex=html.replaceAll(shellVersion,"ec5.0.release-previous-shell").replaceAll(appPin,appPin.replace(/release-[a-f0-9]{8}/,"release-00000000"));
  let pendingSeal=false;
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   const body=fixture.routes.get(url.href);
   if(body)return route.fulfill({body:pendingSeal&&url.hostname==="raw.githubusercontent.com"&&url.pathname.endsWith("/index.html")?previousIndex:body,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
   if(url.protocol==="https:"&&url.origin!==new URL(host.base).origin){try{const res=await fetch(url.href,{headers:{"user-agent":"EverCraftQA/1.0"}});return route.fulfill({status:res.status,headers:{"content-type":res.headers.get("content-type")||"application/octet-stream","access-control-allow-origin":"*"},body:Buffer.from(await res.arrayBuffer())});}catch{return route.abort();}}
   return route.continue();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
  const badged=()=>page.evaluate(()=>[...document.querySelectorAll('#decklist-results .gc')].filter(g=>g.querySelector('.ec-card-grid-gc')).map(g=>g.id.replace('g-','')));
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:30000});
  await page.waitForFunction(k=>!!localStorage.getItem(k),KEY,{timeout:10000});
  let list=await badged();
  for(const s of GC)assert.ok(list.includes(s),"badge after verified load: "+s+" "+JSON.stringify(list));

  // The seal still names the previous shell: serve that older index as the sealed Pages revision.
  pendingSeal=true;
  await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));s.appBuild=s.appBuild.replace(/release-[a-f0-9]{8}/,"release-00000000");s.shellVersion="ec5.0.release-previous-shell";localStorage.setItem(k,JSON.stringify(s));},KEY);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
  await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:20000});
  list=await badged();
  for(const s of GC)assert.ok(list.includes(s),"badge kept on new build while seal pending: "+s+" "+JSON.stringify(list));
  await page.locator("#g-drannith-magistrate button.open").click();
  await page.waitForTimeout(1500);
  const viewer=await page.evaluate(()=>document.querySelector(".viewer")?.innerText.replace(/\s+/g," ")||"");
  assert.match(viewer,/Game Changer/,"viewer Game Changer pill kept on new build while seal pending: "+viewer.slice(0,200));

  // A tampered stored policy must not carry badges into the new build.
  await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));const b=atob(s.payload.commander);let i=b.indexOf("gameChanger");if(i<0)i=10;s.payload.commander=btoa(b.slice(0,i)+String.fromCharCode(b.charCodeAt(i)^1)+b.slice(i+1));localStorage.setItem(k,JSON.stringify(s));},KEY);
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
  await page.waitForTimeout(4000);
  assert.equal(await page.locator("#decklist-results .ec-card-grid-gc").count(),0,"no badges from a tampered stored policy");
  assert.deepEqual(errors,[],"page errors");
  console.log("PASS",wk?"webkit":"chromium","Game Changer badges survive a release while the Commander seal renewal is pending");
 } finally { await browser.close(); await host.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
