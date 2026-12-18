const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",remote=process.env.EVERCRAFT_TEST_URL;
(async()=>{
 const site=remote?{base:remote,close:async()=>{}}:await serveHomeScreen(()=>process.cwd());
 const proxy=remote&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{};
 const browser=await(wk?webkit.launch({...proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({...proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const sizes=[[390,844,34],[320,640,28],[667,320,21],[1280,800,0]];
  for(const [width,height,inset] of sizes){
   const context=await browser.newContext({...((width<1000)?devices[wk?"iPhone 13":"Pixel 7"]:{hasTouch:true}),
     viewport:{width,height},screen:{width,height},serviceWorkers:"block",ignoreHTTPSErrors:!!remote,reducedMotion:"reduce"});
   await useLocalLibrary(context,"Toast geometry QA");
   await context.addInitScript(({inset,height})=>{
    Object.defineProperty(navigator,"standalone",{value:true});
    localStorage.setItem("evercraft:move:v1:notice-dismissed",String(Date.now()));
    const apply=()=>{
     document.documentElement.style.setProperty("--sab",inset+"px");
     document.documentElement.style.setProperty("--sat",(inset?12:0)+"px");
     if(inset)document.documentElement.style.setProperty("--installed-height",(height-16)+"px");
    };
    document.addEventListener("DOMContentLoaded",apply);
   },{inset,height});
   await context.route("**/*",r=>new URL(r.request().url()).origin!==new URL(site.base).origin||!["GET","HEAD","OPTIONS"].includes(r.request().method())?r.abort():r.continue());
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(17000);
   await page.clock.setFixedTime(new Date("2026-12-15T18:00:00Z"));
   await page.goto(site.base+"#/new/sl",{waitUntil:"domcontentloaded"});
   if(remote){
    assert(process.env.EVERCRAFT_EXPECT_SHELL,"require an exact shell version for production toast QA");
    assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),process.env.EVERCRAFT_EXPECT_SHELL);
   }
   const reminder=page.locator('input[data-alert="secret_lair:doomsdrop"]').first();
   await reminder.check();
   const toast=page.locator(".toast.ec-notice");
   await toast.getByText("Release reminder saved",{exact:true}).waitFor();
   const geometry=await toast.evaluate(n=>{
    const r=n.getBoundingClientRect(),dock=document.querySelector("#dock .cap-in").getBoundingClientRect();
    const title=n.querySelector(".ec-notice-title"),icon=n.querySelector(".ec-notice-icon");
    const line=document.createRange();line.selectNodeContents(title);
    const lines=new Set([...line.getClientRects()].map(box=>Math.round(box.top))).size;
    const css=getComputedStyle(n),green=css.getPropertyValue("--ec-state-success").trim();
    const probe=document.createElement("i");probe.style.color=green;n.append(probe);
    const expected=getComputedStyle(probe).color;probe.remove();
    return {gap:dock.top-r.bottom,above:r.top>=0,left:r.left,right:r.right,
      centered:Math.abs((r.left+r.right)/2-(visualViewport.offsetLeft+visualViewport.width/2)),
      lines,ink:getComputedStyle(title).color,icon:getComputedStyle(icon).color,expected,
      compact:n.classList.contains("ec-notice-compact-success"),border:css.borderTopWidth,
      noAnimation:css.animationName==="none",check:!!icon.querySelector("svg"),
      blur:getComputedStyle(n).getPropertyValue("--ec-glass-blur").trim(),
      transparent:getComputedStyle(n).backgroundColor,
      dockHit:!!document.elementFromPoint(dock.x+dock.width/2,dock.y+dock.height/2)?.closest("#dock")};
   });
   assert(geometry.gap>=13&&geometry.gap<=15&&geometry.above&&geometry.left>=11&&geometry.right<=width-11,JSON.stringify({width,height,geometry}));
   assert(geometry.dockHit);assert.equal(geometry.blur,"7px");assert.equal(geometry.transparent,"rgba(0, 0, 0, 0)");
   assert(geometry.centered<=1&&geometry.compact&&geometry.lines===1&&geometry.check&&geometry.noAnimation,JSON.stringify(geometry));
   assert(geometry.expected&&geometry.ink===geometry.expected&&geometry.icon===geometry.expected,JSON.stringify(geometry));
   assert.equal(geometry.border,"0px");
   assert(await page.evaluate(()=>JSON.parse(localStorage.ec5).feed.alerts["secret_lair:doomsdrop"]));
   if(width===390){
    await page.setViewportSize({width,height:height-170});
    await toast.evaluate(el=>{const eventual=()=>el.getBoundingClientRect().bottom<=visualViewport.height;return new Promise((resolve,reject)=>{
      let frames=0;const step=()=>eventual()?resolve():++frames>30?reject(Error("toast clipped after viewport resize")):requestAnimationFrame(step);
      step();
    });});
    await page.setViewportSize({width,height});
   }
   await reminder.uncheck();await toast.getByText("Release reminder off",{exact:true}).waitFor();
   // Real save failure produces the shared persistent Retry + Dismiss actions.
   if(width===667){
    await page.goto(site.base+"#/list/gandalf");
    await page.locator("#g-plains button.open").tap();
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    await viewer.getByRole("button",{name:"Add a copy"}).tap();
    await viewer.getByRole("button",{name:"Close and return"}).tap();
    await page.evaluate(()=>{
     document.documentElement.style.fontSize="200%";
     const save=Storage.prototype.setItem;
     Storage.prototype.setItem=function(key,value){if(key==="ec5")throw new DOMException("Fixture only","QuotaExceededError");return save.call(this,key,value)};
    });
    await page.locator("#ubsave").press("Enter");
    await toast.getByText("Couldn’t save",{exact:true}).waitFor();
    assert(!(await toast.evaluate(n=>n.classList.contains("success-toast")||n.classList.contains("ec-notice-compact-success"))),"persistence failure is never rendered as a success");
    await toast.locator(".ec-notice-detail").evaluate(n=>{n.textContent="Unsaved test edits remain in this browser. ".repeat(25);});
    await toast.locator(".ec-notice-detail").evaluate(n=>{window.dispatchEvent(new Event("resize"));});
    await toast.locator("xpath=self::*[@data-notice-scrollable]").waitFor();
    const long=await toast.evaluate(n=>({bottom:n.getBoundingClientRect().bottom,dock:document.querySelector("#dock").getBoundingClientRect().top,height:n.clientHeight,content:n.scrollHeight,touch:getComputedStyle(n).touchAction}));
    assert(long.bottom<=long.dock-12&&long.height<long.content,JSON.stringify(long));
    assert.equal(long.touch,"pan-y");
    await toast.getByRole("button",{name:"Dismiss notification"}).click();
    await toast.waitFor({state:"detached"});
    assert(await page.locator("#ubsave").isEnabled(),"The gesture and Dismiss must not discard edits.");
   }
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium",width+"×"+height,"installed reminder gap",geometry.gap,"native safety bottom",inset,"PASS");
   await context.close();
  }
 }finally{await browser.close();await site.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
