const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const device=wk?"iPhone 13":"Pixel 7",origin=new URL(server.base).origin;
  async function contextFor(cold=null){
   const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
   await useLocalLibrary(context,"Side preview QA");
   let release,markHeld,held=0;
   const delayed=new Promise(resolve=>{release=resolve});
   const heldReady=new Promise(resolve=>{markHeld=resolve});
   await context.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url());
    if(cold?.has(url.href)&&request.resourceType()==="image"){held++;markHeld();await delayed;}
    if(url.origin!==origin){
     return url.hostname==="cards.scryfall.io"
       ?route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort();
    }
    return route.continue();
   });
   const page=await context.newPage();page.setDefaultTimeout(25000);
   return {context,page,release,held:()=>held,heldReady};
  }
  async function readyTile(page,slug){
   const button=page.locator("#g-"+slug+" > .open");
   await button.scrollIntoViewIfNeeded();
   await page.waitForFunction(slug=>{
    const img=document.getElementById("g-"+slug)?.querySelector(".open img");
    return img?.complete&&img.naturalWidth;
   },slug);
   return button;
  }
  async function enter(page){
   await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
   await page.locator("#g-sol-ring > .open").waitFor();
  }
  // Resolve the actual neighboring printings from the mounted viewer and grid,
  // without reaching into the private app closure or guessing card ordering.
  const first=await contextFor();
  let selection;
  try{
   await enter(first.page);
   await (await readyTile(first.page,"sol-ring")).click();
   await first.page.locator(".viewer").waitFor();
   await first.page.waitForFunction(()=>{
    const slots=document.querySelectorAll(".viewer #track .slot");
    return slots.length===5&&[slots[1],slots[3]].every(el=>{
      const img=el.querySelector(".hi");return el.dataset.s&&img.complete&&img.naturalWidth&&img.classList.contains("on")
    });
   });
   selection=await first.page.evaluate(()=>{
    const slots=document.querySelectorAll(".viewer #track .slot"),prev=slots[1].dataset.s,next=slots[3].dataset.s;
    const grid=document.getElementById("g-"+next)?.querySelector(".open img"),face=slots[3].querySelector(".hi");
    const urls=[grid?.getAttribute("src"),grid?.currentSrc,face.getAttribute("src"),
      ...(grid?.getAttribute("srcset")||"").split(",").map(item=>item.trim().split(/\s+/)[0])].filter(Boolean);
    // Both the large and normal URLs are exact variants of the same card.
    // Include responsive local thumbs and same-printing Scryfall variants.
    const variants=urls.flatMap(url=>[url,url.replace(/\/(?:large|normal|small)\//,"/normal/"),url.replace(/\/(?:large|normal|small)\//,"/large/"),
      url.replace(/(-lg)?\.webp$/,".webp"),url.replace(/(-lg)?\.webp$/,"-lg.webp"),url.replace("/img/t/","/img/")]);
    return {prev,next,urls:[...new Set(variants.map(u=>new URL(u,location.href).href))]};
   });
  }finally{first.release();await first.context.close()}
  const cold=await contextFor(new Set(selection.urls)),page=cold.page;
  try{
   await enter(page);
   await readyTile(page,selection.prev);
   const button=await readyTile(page,"sol-ring");
   await button.click();
   await page.locator(".viewer").waitFor();
   const sides=()=>page.evaluate(()=>[...document.querySelectorAll(".viewer .slot")].map(el=>{
    const slide=el.querySelector(".slide"),hi=slide.querySelector(".hi");
    return {slug:el.dataset.s,side:el.classList.contains("side"),present:!!slide.querySelector(".viewer-side-preview"),
      admitted:slide.dataset.viewerSideReady==="1",visible:getComputedStyle(slide).visibility==="visible",
      realImageVisible:getComputedStyle(hi).visibility==="visible",decoded:hi.complete&&hi.naturalWidth>0&&hi.classList.contains("on")};
   }));
   const before=await sides();
   const prev=before.find(x=>x.slug===selection.prev&&x.side);
   const next=before.find(x=>x.slug===selection.next&&x.side);
   assert(prev?.present&&prev.admitted&&prev.visible&&!prev.realImageVisible,"warm preview must enter as one decoded opaque snapshot");
   assert(next&&!next.present&&!next.admitted&&!next.visible&&!next.realImageVisible,"cold preview must not paint a rim or incomplete face");
   let timer;
   try{await Promise.race([cold.heldReady,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("No cold artwork request intercepted")),10000)})]);}
   finally{clearTimeout(timer);}
   assert(cold.held()>0,"cold fixture really intercepted artwork");
   cold.release();
   await page.waitForFunction(slug=>[...document.querySelectorAll(".viewer .slot.side")].some(el=>{
    const hi=el.querySelector(".hi");return el.dataset.s===slug&&hi.complete&&hi.naturalWidth&&hi.classList.contains("on")
   }),selection.next);
   // Sample animation frames after actual asynchronous decode and after a
   // forced same-selection geometry refresh; no late neighbor may appear.
   await page.evaluate(()=>window.dispatchEvent(new Event("resize")));
   for(let frame=0;frame<5;frame++){
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    const state=(await sides()).find(x=>x.slug===selection.next&&x.side);
    assert(state.decoded&&!state.present&&!state.admitted&&!state.visible&&!state.realImageVisible,"late image must remain nonpainting until navigation");
   }
   await page.locator(".viewer .v-arrow.r").click();
   await page.waitForFunction(slug=>document.querySelector(".viewer .slot:not(.side)")?.dataset.s===slug,selection.next);
   const center=(await sides()).find(x=>!x.side);
   assert.equal(center.slug,selection.next);
   assert(center.visible&&center.realImageVisible,"the newly selected face remains independently visible");
   await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight")&&!document.querySelector("#track").getAnimations().length);
   await page.locator(".viewer .v-close").click();
   await page.locator(".viewer").waitFor({state:"detached"});
   await button.click();
   await page.locator(".viewer").waitFor();
   const reopened=(await sides()).find(x=>x.slug===selection.next&&x.side);
   assert(reopened.present&&reopened.admitted&&reopened.visible&&!reopened.realImageVisible,"next explicit opening can admit the now-decoded preview");
   await page.locator(".viewer .v-close").click();
   await page.locator(".viewer").waitFor({state:"detached"});
   console.log(device,"PASS: actual Decklist warm/cold neighbors, delayed decode, resize, next card, close/reopen; exact preview never appears asynchronously");
  }finally{cold.release();await cold.context.close()}
 }finally{await browser?.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
