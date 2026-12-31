// Focus handling and original test from #1166, commit 875d2b1cc03151ae5692fb067236cc71067c0e6b.
// Normal Tools > Card Price Scanner journey, with deterministic camera denial.
// No real camera permission prompt or device/account data is used.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Scanner recovery QA");
   await context.addInitScript(()=>{
    window.cameraRequests=0;window.holdCamera=false;
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
      enumerateDevices:async()=>[{kind:"videoinput",deviceId:"wide",label:"Back Camera"}],
      getUserMedia:async()=>{
       window.cameraRequests++;
       if(window.holdCamera)await new Promise((_,reject)=>{window.denyPendingCamera=()=>{window.denyPendingCamera=null;reject(new DOMException("Denied","NotAllowedError"))}});
       throw new DOMException("Denied","NotAllowedError");
      }
    }});
    window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:"",confidence:0}}),terminate:async()=>{}})};
   });
   await context.route(u=>u.origin!==new URL(host.base).origin,route=>route.abort());
   const page=await context.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(20000);
   await page.goto(host.base+"#/utilities");
   await page.getByRole("link",{name:"Card Price Scanner",exact:true}).tap();
   await page.getByRole("heading",{name:"Card Price Scanner",exact:true}).waitFor();
   const opener=page.getByRole("button",{name:"Open camera",exact:true});
   await opener.focus();await page.keyboard.press("Enter");
   const modal=page.getByRole("dialog",{name:"Scan a card"});await modal.waitFor();
   const status=modal.locator("#scst"),retry=modal.getByRole("button",{name:"Retry camera",exact:true}),help=modal.locator(".scan-permission-help > summary");
   const search=modal.getByRole("button",{name:"Search by name instead",exact:true}),close=modal.getByRole("button",{name:"Close scanner",exact:true});
   const blocked=()=>modal.getByText("Camera access was blocked.",{exact:true}).waitFor();
   const active=locator=>locator.evaluate(el=>el===document.activeElement);
   const requests=()=>page.evaluate(()=>window.cameraRequests);
   await blocked();assert.equal(await requests(),1);
   assert(await retry.isVisible());assert(await search.isVisible());
   assert.equal(await modal.getByLabel("Take a card photo").getAttribute("capture"),"environment");
   assert(await modal.getByLabel("Upload a card photo").count());
   for(const [width,height] of [[320,568],[375,844],[390,844],[430,932],[440,932],[844,390],[1280,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const g=await help.evaluate(el=>{
     const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();
     return {h:r.height,w:r.width,left:r.left,right:r.right,pLeft:p.left,pRight:p.right,clipped:el.scrollWidth>el.clientWidth+1};
    });
    assert(g.h>=43.5&&g.w>=43.5&&!g.clipped,JSON.stringify({width,height,g}));
    assert(Math.abs(g.left-g.pLeft)<=1&&Math.abs(g.right-g.pRight)<=1,"full help row is available to touch");
   }
   await page.setViewportSize({width:320,height:568});
   await help.scrollIntoViewIfNeeded();const box=await help.boundingBox();assert(box);
   const x=box.x+box.width-4,y=box.y+box.height-4;
   assert(await help.evaluate((el,{x,y})=>el===document.elementFromPoint(x,y)||el.contains(document.elementFromPoint(x,y)),{x,y}));
   await page.touchscreen.tap(x,y);
   assert(await help.evaluate(el=>el.parentElement.open),"far-edge touch opens recovery instructions");
   await modal.getByText(/site settings|Website Settings|Home Screen app/).waitFor();
   await help.focus();await page.keyboard.press("Enter");assert.equal(await help.evaluate(el=>el.parentElement.open),false);
   const beginRetry=async()=>{
    await page.evaluate(()=>window.holdCamera=true);
    await retry.focus();await page.keyboard.press("Enter");
    await page.waitForFunction(()=>typeof window.denyPendingCamera==="function");
    assert.equal(await status.innerText(),"Opening camera…");
    assert(await active(status),"focus stays with the pending scanner status instead of falling to body");
    assert.equal(await retry.count(),0);
   };
   const deny=async()=>{await page.evaluate(()=>window.denyPendingCamera());await blocked()};
   await beginRetry();assert.equal(await requests(),2);await deny();
   assert(await active(retry),"repeat denial returns keyboard focus to the new Retry camera control");
   await beginRetry();assert.equal(await requests(),3);await search.focus();await deny();
   assert(await active(search),"denial must not steal focus from another fallback the user chose");
   await beginRetry();assert.equal(await requests(),4);await close.focus();await page.keyboard.press("Enter");
   await modal.waitFor({state:"detached"});assert(await active(opener),"closing returns focus to original Tools scanner action");
   await page.evaluate(()=>window.denyPendingCamera());
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.equal(await modal.count(),0);assert(await active(opener));assert.equal(await requests(),4);
   assert.deepEqual(errors,[]);
   console.log(engine+": scanner recovery 44px help, repeat denial, fallback focus, and safe close PASS");
  }finally{await context.close()}
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
