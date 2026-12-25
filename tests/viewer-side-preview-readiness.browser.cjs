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
   let release,held=0;
   const delayed=new Promise(resolve=>{release=resolve});
   await context.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url());
    if(cold?.has(url.href)&&request.resourceType()==="image"){held++;await delayed;}
    if(url.origin!==origin){
     return url.hostname==="cards.scryfall.io"
       ?route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort();
    }
    return route.continue();
   });
   const page=await context.newPage();page.setDefaultTimeout(25000);
   return {context,page,release,held:()=>held};
  }
  async function enter(page){
   await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
   await page.locator("#g-sol-ring > .open").waitFor();
   await page.waitForFunction(()=>typeof Bd==="function"&&Bd("list").some(c=>c.s==="sol-ring"));
   return page.evaluate(()=>{
    const list=Bd("list"),i=list.findIndex(c=>c.s==="sol-ring");
    const next=list[(i+1)%list.length],prev=list[(i+list.length-1)%list.length];
    const urls=[Te(next,true),Te(next,false),Is(Te(next,false)),deckTileSource(next,Te(next,false),ge(next)).url];
    return {next:next.s,prev:prev.s,urls:[...new Set(urls.filter(Boolean).map(u=>new URL(u,location.href).href))]};
   });
  }
  // Resolve the actual neighboring printings from the current Decklist, not a
  // fixture assumption about card ordering or a guessed Scryfall identity.
  const first=await contextFor();
  let selection;
  try{selection=await enter(first.page)}finally{first.release();await first.context.close()}
  const cold=await contextFor(new Set(selection.urls)),page=cold.page;
  try{
   assert.deepEqual(await enter(page),selection);
   await page.evaluate(async slug=>{
    const card=Bd("list").find(c=>c.s===slug);
    await bn(Te(card,false),true);
   },selection.prev);
   const button=page.locator("#g-sol-ring > .open");
   await button.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>{const img=document.querySelector("#g-sol-ring > .open img");return img?.complete&&img.naturalWidth});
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
