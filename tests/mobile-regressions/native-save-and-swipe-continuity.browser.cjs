const assert=require("node:assert/strict");
const {deflateSync}=require("node:zlib");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
// Deliberately synthetic artwork: identical identity, different resolution,
// with genuine alpha at the save-quality PNG's corners. No live CDN reliance.
function bitmap(w,h){
 const chunk=(type,data)=>{
  const name=Buffer.from(type),bytes=Buffer.concat([name,data]);
  let crc=0xffffffff;
  for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const size=Buffer.alloc(4),checksum=Buffer.alloc(4);
  size.writeUInt32BE(data.length);checksum.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([size,bytes,checksum]);
 };
 const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;
 const raw=Buffer.alloc((w*4+1)*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let i=y*(w*4+1)+1+x*4;
  raw[i]=65;raw[i+1]=111;raw[i+2]=90;
  raw[i+3]=Math.min(x,w-1-x)<12&&Math.min(y,h-1-y)<12?0:255;
 }
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
}
const low=bitmap(672,936),high=bitmap(745,1040);
const gisa="44d7906e-8a89-4644-acb5-46fbe97ab39f",liliana="cb28d217-795e-4320-a032-cd713f7ecc8a";
(async()=>{
 const host=process.env.EVERCRAFT_TEST_URL?null:await serveHomeScreen(()=>process.cwd());
 const base=process.env.EVERCRAFT_TEST_URL||host.base;
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Native artwork continuity");
  let releasePNG;const pngGate=new Promise(r=>releasePNG=r);
  const origin=new URL(base).origin;
  await ctx.route(url=>url.hostname==="cards.scryfall.io"||url.origin===origin&&url.pathname.startsWith("/img/")&&/\.(webp|png|jpg)$/.test(url.pathname),async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path.includes(liliana)||path.includes("liliana-dreadhorde-general"))return route.fulfill({status:503,headers:{"cache-control":"no-store"},body:"Exact artwork unavailable"});
   if(path.startsWith("/png/")&&path.includes(gisa))await pngGate;
   return route.fulfill({body:path.startsWith("/png/")?high:low,contentType:"image/png",headers:{"cache-control":"no-store","access-control-allow-origin":"*"}});
  });
  await ctx.route(url=>url.origin!==origin&&url.hostname!=="cards.scryfall.io",route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
  const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.goto(base+"?test=#/list/gisa");
  await page.locator(".gc button.open").first().tap();
  await page.locator(".viewer .slot:not(.side) .slide").tap();
  await page.waitForFunction(()=>{const v=window.__ec?.LB();return v?.phase==="open"&&v.nativePreviewRequest?.source&&v.neighbors?.get(v.list.length-1)?.decoded&&v.neighbors?.get(2)?.decoded});
  // Snapshot the mounted node and matte, after the normal entrance finishes.
  await page.evaluate(async()=>{
   const v=window.__ec.LB(),matte=v.d.querySelector(".lb-atmosphere");
   await Promise.all(matte.getAnimations().map(a=>a.finished.catch(()=>{})));
   window.beforeNative={img:v.img,src:v.img.currentSrc,matte,artSource:matte.__artSource,draws:0,entrance:matte.__entrance,transform:v.img.style.transform,index:v.i};
   const draw=CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage=function(...args){if(this.canvas===matte)window.beforeNative.draws++;return draw.apply(this,args)};
   const prior=v.neighbors.get(v.list.length-1);
   prior.decoded=false;prior.ready=new Promise(r=>window.completePendingNeighbor=()=>{prior.decoded=true;r(true)});
  });
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(()=>window.__ec.LB().requestedIndex!=null);
  await page.evaluate(async()=>{const v=window.__ec.LB();await v.artSettle?.finished.catch(()=>{});window.beforeNative.transform=v.img.style.transform;});
  // Model WebKit's stationary native handoff when it cancels before any
  // contextmenu. This tests app-owned repaint, not the proprietary OS menu.
  await page.evaluate(()=>{
   const v=window.__ec.LB(),point=v.img.getBoundingClientRect();
   const send=type=>v.img.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:93,pointerType:"touch",isPrimary:true,clientX:point.x+30,clientY:point.y+30}));
   send("pointerdown");send("pointercancel");
   window.completePendingNeighbor();window.dispatchEvent(new Event("resize"));
  });
  releasePNG();
  await page.waitForFunction(()=>window.__ec.LB().nativePreviewRequest?.image?.naturalWidth===745);
  const frozen=await page.evaluate(()=>{
   const v=window.__ec.LB(),b=window.beforeNative;
   return {sameNode:v.img===b.img,src:v.img.currentSrc===b.src,matte:v.d.querySelector(".lb-atmosphere")===b.matte,
    tint:b.matte.__artSource===b.artSource,entrance:b.matte.__entrance===b.entrance,transform:v.img.style.transform===b.transform,
    index:v.i===b.index,owner:v.nativeLiftImage===v.img,pending:v.requestedIndex,images:v.d.querySelectorAll(".lb-img").length,
    hidden:b.matte.hidden,callout:getComputedStyle(v.img).getPropertyValue("-webkit-touch-callout")};
  });
  assert.deepEqual({...frozen,callout:undefined},{sameNode:true,src:true,matte:true,tint:true,entrance:true,transform:true,index:true,owner:true,pending:null,images:1,hidden:false,callout:undefined});
  if(wk&&frozen.callout)assert.notEqual(frozen.callout,"none","native save/copy action remains enabled");
  await page.evaluate(()=>{
   const v=window.__ec.LB(),rect=v.img.getBoundingClientRect();
   for(const type of ["pointerdown","pointerup"])v.img.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:94,pointerType:"touch",isPrimary:true,clientX:rect.x+30,clientY:rect.y+30}));
  });
  await page.waitForFunction(()=>window.__ec.LB().img.naturalWidth===745);
  assert.deepEqual(await page.evaluate(()=>{
   const v=window.__ec.LB(),b=window.beforeNative;
   return {exact:v.img.currentSrc.includes("/png/")&&v.img.currentSrc.includes(v.c.sid),tint:b.draws===0&&b.matte.__artSource===v.lo,entrance:b.matte.__entrance===b.entrance,visible:!b.matte.hidden,images:v.d.querySelectorAll(".lb-img").length};
  }),{exact:true,tint:true,entrance:true,visible:true,images:1});
  // First unavailable exact printing remains retryable; long-term outage cannot
  // trap a deliberate repeated swipe if the next exact face is already ready.
  await page.keyboard.press("ArrowRight");
  await page.locator(".lb-status").getByText(/Couldn’t load Liliana/).waitFor();
  assert.equal(await page.evaluate(()=>window.__ec.LB().i),0);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(()=>window.__ec.LB().i===2);
  assert.equal(await page.locator(".lb").getAttribute("aria-label"),"Enlarged card: Carrion Feeder");
  assert.match(await page.locator(".lb-status").textContent(),/Skipped Liliana/);
  assert.equal(await page.locator(".lb-img:not([aria-hidden])").count(),1);
  await page.getByRole("button",{name:"Close enlarged card"}).tap();
  await page.locator(".lb").waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": exact native save snapshot, late PNG matte continuity, pending navigation cancellation and repeated failed swipe recovery PASS");
 }finally{await browser.close();await host?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
