const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const candidate=process.cwd(), prior=process.env.EVERCRAFT_LAIR_PRIOR_ROOT;
const doom="secret_lair:doomsdrop";
const workerVersion=root=>fs.readFileSync(path.join(root,"sw.js"),"utf8").match(/var V='([^']+)'/)[1];
(async()=>{
 let releaseRoot=candidate,hold=false,delayed=0;
 const host=await serveHomeScreen(()=>releaseRoot,{transform:async(name,bytes)=>{
   if(hold&&name==="/feed5.json"){
     delayed++;
     await new Promise(resolve=>setTimeout(resolve,7200));
   }
   return bytes;
 }});
 // The loopback fixture does not proxy/forward internet traffic.
 const proxy={server:new URL(host.base).origin,bypass:"127.0.0.1,localhost"};
 const browser=await (wk?webkit.launch({proxy}):chromium.launch({proxy,
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"allow",reducedMotion:"reduce",timezoneId:"America/Chicago"});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
  await useLocalLibrary(ctx,"Native release feed QA",{feed:{alerts:{[doom]:true}}});
  let page=await ctx.newPage();page.setDefaultTimeout(60000);
  await page.clock.setFixedTime(new Date("2026-12-13T19:30:00Z"));
  await page.goto(host.base+"#/new/sl",{waitUntil:"domcontentloaded"});
  const teaser=()=>page.locator('[data-release-id="'+doom+'"]');
  await teaser().waitFor();
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  if(!await page.evaluate(()=>!!navigator.serviceWorker.controller))await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  hold=true;
  const probe=await page.evaluate(async id=>{
    const at=performance.now();
    const response=await fetch("feed5.json?v=zeta-sale-details1",{cache:"no-cache",signal:AbortSignal.timeout(6500)});
    const catalog=await response.json();
    return {elapsed:performance.now()-at,status:response.status,exact:catalog.sl.find(item=>item.id===id)};
  },doom);
  assert.equal(probe.status,200);
  assert.equal(probe.exact.start,null);
  assert.equal(probe.exact.status,"announced");
  assert.ok(delayed>0,"a real network request was deliberately held beyond the caller's timeout");
  assert.ok(probe.elapsed<6500,JSON.stringify(probe));
  await page.reload({waitUntil:"domcontentloaded"});
  await teaser().waitFor();
  assert.equal(await teaser().getByRole("checkbox").isChecked(),true);
  assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),workerVersion(candidate));
  console.log((wk?"WebKit":"Chromium")+": controlled native SW returned undated Doomsdrop from catalog in "+Math.round(probe.elapsed)+" ms while origin held for 7200 ms; saved bell survived reload");
  hold=false;
  if(prior){
    releaseRoot=prior;
    if(!wk){
      await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
      const blank=await activateWaitingWorker(ctx,page,host.base);
      page=blank;
    }else{
      // Verify clean rollback registration and retained browser state on
      // WebKit, without claiming its natural idle-worker handoff timing.
      await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.unregister();});
      await page.close();
      page=await ctx.newPage();
    }
    page.setDefaultTimeout(60000);
    // The rollback assertion concerns an undated teaser and does not need
    // a new fake clock in WebKit's restarted document.
    await page.goto(host.base+"#/new/sl",{waitUntil:"domcontentloaded"});
    await teaser().waitFor();
    assert.equal(await teaser().getByRole("checkbox").isChecked(),true);
    assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),workerVersion(prior));
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    console.log((wk?"WebKit":"Chromium")+": prior shell rollback reopened with its exact version and the original saved reminder");
  }
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1;});
