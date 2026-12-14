const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const localHTML=(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes;
const settling=()=>new Promise(resolve=>setTimeout(resolve,450));
async function run(host,engine){
 const b=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]}:{});
 try{
  const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Overlay scroll owner fixture");
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const p=await ctx.newPage(),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(22000);
  const main=p.locator("#app>main.screen"),filters=p.locator(".directory-filter-sheet"),trigger=p.getByRole("button",{name:/Advanced filters/});
  const scroll=()=>main.evaluate(el=>el.scrollTop);
  await p.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
  await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
  assert.equal(await scroll(),0);
  await p.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
  await p.getByRole("tab",{name:"Upcoming Cards"}).tap();
  await p.locator(".directory-card").first().waitFor();
  const move=()=>main.evaluate(el=>{el.scrollTop=180;return el.scrollTop});
  assert.equal(await move(),180);
  await trigger.tap();
  await filters.waitFor();
  const outgoing=await scroll();assert(outgoing>80);
  const held=await main.elementHandle();
  await filters.getByRole("button",{name:"Close",exact:true}).tap();
  await filters.waitFor({state:"detached"});
  await settling();
  assert.equal(await scroll(),outgoing,"Closing a sheet on the same page restores its exact scroll");
  assert(await held.evaluate(el=>el===document.querySelector("#app>main.screen")));
  assert(await trigger.evaluate(el=>el===document.activeElement));
  await trigger.tap();await filters.waitFor();
  const frames=await p.evaluate(async()=>{
   window.location.hash="/home";
   const result=[];
   for(let i=0;i<16;i++){
    await new Promise(requestAnimationFrame);
    const current=document.querySelector("#app>main.screen");
    if(current?.matches(".home-page"))result.push(current.scrollTop);
   }
   return result;
  });
  assert(frames.length>0&&frames.every(y=>y===0),"The incoming Home never receives the outgoing Cards scroll: "+JSON.stringify(frames));
  assert.equal(await scroll(),0);
  await settling();
  assert.equal(await scroll(),0,"No delayed geometry callback applies stale scroll");
  assert.deepEqual(errors,[]);
  console.log(engine.name(),"Home stayed at 0 across "+frames.length+" painted frames after leaving a sheet at "+outgoing+"px; same-route scroll and focus restored");
 }finally{await b.close()}
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:localHTML});
 try{for(const engine of [chromium,webkit]){
  if(process.env.EVERCRAFT_QA_ENGINE&&engine.name()!==process.env.EVERCRAFT_QA_ENGINE)continue;
  await run(host,engine);
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
