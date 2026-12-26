// Real mobile-browser motion acceptance independent of the current glass color.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   await useLocalLibrary(ctx,"Motion QA");
   await ctx.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window);
    window.__segSamples=0;window.__segGeometryReads=0;
    const rect=Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect=function(){if(this.matches(".magic-tabs"))window.__segGeometryReads++;return rect.call(this)};
    window.requestAnimationFrame=fn=>raf(time=>{if(fn.name==="trackPainted")window.__segSamples++;fn(time);});
   });
   const page=await ctx.newPage(),errors=[];
   page.on("pageerror",e=>{if(!/access control checks|Load failed/.test(e.message))errors.push(e.message)});
   const route="#/new/previews",sel=".magic-tabs";
   await page.goto(host.base+route,{waitUntil:"domcontentloaded"});
   const rail=page.locator(sel);
   await rail.locator(".ec-seg-indicator[data-ready='1']").waitFor({state:"attached"});
   const count=()=>page.evaluate(()=>window.__segSamples);
   async function settled(expected){
    await page.waitForFunction(({sel,expected})=>{
     const rail=document.querySelector(sel),pill=rail?.querySelector(".ec-seg-indicator[data-ready='1']");
     const active=rail?.querySelector(".on,[aria-selected='true'],[aria-pressed='true']");
     if(!pill||!active||active.textContent.trim()!==expected)return false;
     const r=pill.getBoundingClientRect(),a=active.getBoundingClientRect();
     return [r.x-a.x,r.y-a.y,r.width-a.width,r.height-a.height].every(n=>Math.abs(n)<=1);
    },{sel,expected});
    await page.waitForTimeout(650);
    const first=await count();await page.waitForTimeout(300);
    assert.equal(await count(),first,"no idle geometry polling at "+width+"px");
    const box=await rail.evaluate(el=>{
     const p=el.querySelector(".ec-seg-indicator"),a=el.querySelector(".on,[aria-selected='true'],[aria-pressed='true']");
     const r=p.getBoundingClientRect(),s=a.getBoundingClientRect();
     return [r.x-s.x,r.y-s.y,r.width-s.width,r.height-s.height];
    });
    assert(box.every(n=>Math.abs(n)<=1),JSON.stringify(box));
    assert.equal(await rail.locator(".ec-seg-indicator").count(),1);
   }
   await settled("Card Previews");
   const unrelated=await page.evaluate(async()=>{
    const box=document.createElement("div");box.hidden=true;const before=window.__segGeometryReads;
    document.body.append(box);box.classList.add("qa-unrelated");box.append(document.createElement("span"));box.remove();
    await Promise.resolve();await Promise.resolve();await Promise.resolve();
    return window.__segGeometryReads-before;
   });
   assert.equal(unrelated,0,"unrelated DOM changes must not read active segmented geometry");
   const prior=await count();
   await rail.getByText("Commander Precons",{exact:true}).evaluate(el=>el.click());
   // Prove a normal glide is sampled independently of the rapid sequence:
   // WebKit may coalesce all three taps before a frame can be presented.
   await page.waitForFunction(prior=>window.__segSamples>prior,prior,{timeout:5000});
   await settled("Commander Precons");
   await rail.getByText("Secret Lair",{exact:true}).evaluate(el=>el.click());
   await page.waitForTimeout(75);
   await rail.getByText("Card Previews",{exact:true}).evaluate(el=>el.click());
   await page.waitForTimeout(75);
   await rail.getByText("Secret Lair",{exact:true}).evaluate(el=>el.click());
   await settled("Secret Lair");
   await rail.getByText("Commander Precons",{exact:true}).evaluate(el=>el.click());
   await page.emulateMedia({reducedMotion:"reduce"});
   await settled("Commander Precons");
   await rail.getByText("Card Previews",{exact:true}).evaluate(el=>el.click());
   await settled("Card Previews");
   await page.evaluate(()=>location.hash="#/home");
   await rail.waitFor({state:"detached"});await page.waitForTimeout(450);
   const final=await count();await page.waitForTimeout(300);
   assert.equal(await count(),final,"no frame polling after route departure");
   assert.deepEqual(errors,[]);
   console.log("PASS",wk?"webkit":"chromium",width,"idle, rapid selection, reduce motion, route exit");
   await ctx.close();
  }
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
