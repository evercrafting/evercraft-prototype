const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=(process.env.EVERCRAFT_QA_ENGINE||process.env.ENGINE)==="webkit";
const key="evercraft:directory-environment:v1";
const beforeAfter=async(page,ms=900)=>page.evaluate(async ms=>{
 const gaps=[];let last=null;
 await new Promise(done=>{
   const start=performance.now();
   function tick(now){
     if(last!==null)gaps.push(now-last);
     if(now-start>=ms)return done();
     last=now;requestAnimationFrame(tick);
   }requestAnimationFrame(tick);
 });
 gaps.sort((a,b)=>a-b);
 return {frames:gaps.length,p50:gaps[Math.floor(gaps.length*.50)],p95:gaps[Math.floor(gaps.length*.95)]};
},ms);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const origin=new URL(host.base).origin;
 try{
  for(const width of wk?[320,390]:[320,412,1024]){
   const context=await browser.newContext({
    ...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:730},
    reducedMotion:"no-preference",deviceScaleFactor:1,serviceWorkers:"block"
   });
   await useLocalLibrary(context,"Living art QA");
   await context.addInitScript(()=>{
     const draft=CanvasRenderingContext2D.prototype.drawImage;
     window.ambientPaint={draws:0,cpu:0};
     CanvasRenderingContext2D.prototype.drawImage=function(...args){
       if(this.canvas.matches("[data-environment-patch]")){
         const start=performance.now();
         try{return draft.apply(this,args);}
         finally{window.ambientPaint.draws++;window.ambientPaint.cpu+=performance.now()-start;}
       }
       return draft.apply(this,args);
     };
   });
   await context.route("**/*",r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin)return r.continue();
    if(url.hostname==="api.scryfall.com")return r.fulfill({status:404,contentType:"application/json",
     headers:{"access-control-allow-origin":"*"},body:'{"object":"error","code":"not_found"}'});
    return r.abort();
   });
   const page=await context.newPage(),requests=[],errors=[];
   page.setDefaultTimeout(11000);
   page.on("request",req=>requests.push(req.url()));
   page.on("pageerror",err=>errors.push(err.message));
   const dir=()=>page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
   const banner=page.locator(".directory-page>.directory-hero");
   const motion=banner.locator(".directory-environment");
   const measures=()=>page.evaluate(()=>[".directory-hero","#cards-title",".directory-search"].map(s=>{
    const n=document.querySelector(s),r=n.getBoundingClientRect();
    // Layout coordinates exclude the approved existing title reveal transform.
    return [n.offsetLeft,n.offsetTop,r.width,r.height].map(x=>Math.round(x*100)/100);
   }));
   const paintCount=()=>page.evaluate(()=>ambientPaint.draws);
   await dir();
   await banner.locator("img").evaluate(img=>img.decode());
   assert.equal(await motion.count(),0);
   const original=await measures();
   const source=await banner.locator("img").evaluate(img=>[img.currentSrc,img.getAttribute("srcset")]);
   const baseline=await beforeAfter(page);
   if(process.env.SHOTS)await banner.screenshot({path:process.env.SHOTS+"/"+(wk?"webkit":"chromium")+"-"+width+"-static.png"});
   await page.getByRole("button",{name:"Open menu"}).click();
   await page.locator(".drawer").getByText("Settings",{exact:true}).click();
   const toggle=page.getByRole("checkbox",{name:/Environmental animation/});
   await toggle.waitFor();
   assert.equal(await toggle.isChecked(),false);
   await toggle.evaluate(n=>n.click());
   assert.equal(await toggle.isChecked(),true);
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),"1");
   await dir();
   await motion.waitFor();
   assert.deepEqual(await measures(),original);
   assert.deepEqual(await banner.locator("img").evaluate(img=>[img.currentSrc,img.getAttribute("srcset")]),source);
   const canvases=motion.locator("canvas");
   const total=await canvases.evaluateAll(n=>n.reduce((total,c)=>total+c.width*c.height,0));
   assert.equal(await canvases.count(),6);
   assert(total<19000,"bounded output; three backing buffers per patch");
   const read=()=>canvases.evaluateAll(nodes=>nodes.map(c=>{
    const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    let s=0;for(let i=0;i<a.length;i++)s=((s<<5)-s+a[i])|0;
    return s;
   }));
   const scene=await read();
   const go=await paintCount();
   const live=await beforeAfter(page,1500);
   const delta=await paintCount()-go;
   assert(delta>=6&&delta<=126,"capped patch paints: "+delta);
   assert.notDeepEqual(await read(),scene,"the existing texture actually moves");
   if(process.env.SHOTS)await banner.screenshot({path:process.env.SHOTS+"/"+(wk?"webkit":"chromium")+"-"+width+"-motion.png"});
   await page.getByRole("button",{name:"Advanced filters"}).click();
   await motion.waitFor({state:"detached"});
   const afterModal=await paintCount();
   await page.waitForTimeout(180);
   assert.equal(await paintCount(),afterModal);
   await page.keyboard.press("Escape");
   await motion.waitFor();
   await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide")));
   await motion.waitFor({state:"detached"});
   const afterPageHide=await paintCount();
   await page.waitForTimeout(180);
   assert.equal(await paintCount(),afterPageHide);
   await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pageshow")));
   await motion.waitFor();
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.locator(".directory-footer").scrollIntoViewIfNeeded();
   await motion.waitFor({state:"detached"});
   const afterScroll=await paintCount();
   await page.waitForTimeout(250);
   assert.equal(await paintCount(),afterScroll);
   await banner.scrollIntoViewIfNeeded();
   await motion.waitFor();
   await page.emulateMedia({reducedMotion:"reduce"});
   await motion.waitFor({state:"detached"});
   const afterReduced=await paintCount();
   await page.waitForTimeout(150);
   assert.equal(await paintCount(),afterReduced);
   await page.emulateMedia({reducedMotion:"no-preference"});
   await motion.waitFor();
   await page.locator("#capnav").getByRole("link",{name:"Home",exact:true}).click();
   await page.waitForURL("**/#/home");
   await page.locator("#home-title").waitFor();
   assert.equal(await page.locator(".directory-environment").count(),0);
   await page.getByRole("button",{name:"Open menu"}).click();
   await page.locator(".drawer").getByText("Settings",{exact:true}).click();
   await toggle.waitFor();
   assert.equal(await toggle.isChecked(),true);
   await toggle.evaluate(n=>n.click());
   await dir();await banner.locator("img").evaluate(img=>img.decode());
   assert.equal(await motion.count(),0);
   assert.deepEqual(requests.filter(x=>{
    const u=new URL(x);
    return u.origin===origin&&/environment|\.mp4$|\.webm$/.test(u.pathname);
   }),[]);
   assert.deepEqual(errors,[]);
   const cpu=await page.evaluate(()=>ambientPaint.cpu);
   console.log(JSON.stringify({engine:wk?"webkit":"chromium",width,baseline,live,approxBackingBytes:total*4*3,draws:delta,measuredSubmitMs:cpu}));
   await context.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
