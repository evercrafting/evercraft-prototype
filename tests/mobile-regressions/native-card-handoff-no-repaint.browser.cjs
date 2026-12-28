const assert=require("node:assert/strict");
const {deflateSync}=require("node:zlib");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
function rasterCard(width,transparent=false){
 const height=Math.round(width*1.39),r=Math.round(width*.056);
 const data=Buffer.alloc((width*4+1)*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const dx=Math.max(0,r-(x+.5),x+.5-(width-r));
  const dy=Math.max(0,r-(y+.5),y+.5-(height-r));
  const inside=dx*dx+dy*dy<=r*r;
  const offset=y*(width*4+1)+1+x*4;
  data[offset]=inside?0x34:255;data[offset+1]=inside?0x4d:255;
  data[offset+2]=inside?0x35:255;data[offset+3]=inside||!transparent?255:0;
 }
 function chunk(name,body){
  const type=Buffer.from(name),payload=Buffer.concat([type,body]);
  let crc=0xffffffff;
  for(const byte of payload){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const head=Buffer.alloc(4),tail=Buffer.alloc(4);
  head.writeUInt32BE(body.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([head,payload,tail]);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
// Regression: early native touch cancellation with NO contextmenu and a
// completed long hold must leave the actual card completely unpainted.
// Only the web-owned handoff is testable here; iOS chrome is not.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const engine=process.env.EVERCRAFT_QA_ENGINE;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 let releasePNG;
 const ready=new Promise(resolve=>releasePNG=resolve);
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Native hold snapshot QA");
  const jpeg=rasterCard(672),png=rasterCard(745,true);
  await context.route(url=>url.origin!==new URL(host.base).origin,async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="cards.scryfall.io"){
    if(url.pathname.startsWith("/png/")){await ready;return route.fulfill({body:png,contentType:"image/png"});}
    return route.fulfill({body:jpeg,contentType:"image/png"});
   }
   return route.fulfill({status:404,body:"{}",contentType:"application/json",headers:{"access-control-allow-origin":"*"}});
  });
  const page=await context.newPage();
  await page.goto(host.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
  const tile=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
  await tile.waitFor();await tile.scrollIntoViewIfNeeded();await tile.tap({force:true});
  const center=page.locator(".viewer .slot:not(.side) .slide");
  await center.waitFor();await center.tap({force:true});
  const full=page.locator(".lb .lb-img:not([aria-hidden])");
  await full.waitFor();
  await page.waitForFunction(()=>{const el=document.querySelector(".lb");return el&&!el.classList.contains("is-shared-moving")&&el.querySelector(".lb-img")?.naturalWidth>0;});
  const old=await full.elementHandle(),rect=await full.boundingBox();
  const initial=await full.evaluate(img=>({style:img.getAttribute("style"),radius:getComputedStyle(img).borderRadius,rim:getComputedStyle(img).boxShadow}));
  assert.equal(await full.evaluate(img=>getComputedStyle(img).webkitTapHighlightColor),"rgba(0, 0, 0, 0)");
  await full.evaluate(img=>{
    window.__nativeHoldStyleWrites=0;
    window.__nativeHoldObserver=new MutationObserver(changes=>{window.__nativeHoldStyleWrites+=changes.length});
    window.__nativeHoldObserver.observe(img,{attributes:true,attributeFilter:["style","src","class"]});
    img.dispatchEvent(new PointerEvent("pointerdown",{pointerId:91,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
  });
  await page.waitForTimeout(100);
  // Some native cancellations precede contextmenu entirely. Do not rely on
  // the previous 300ms cutoff or on a trusted contextmenu arriving later.
  await full.evaluate(img=>img.dispatchEvent(new PointerEvent("pointercancel",{pointerId:91,pointerType:"touch",bubbles:true,clientX:100,clientY:200})));
  releasePNG();
  await page.waitForFunction(()=>Array.from(performance.getEntriesByType("resource")).some(r=>r.name.includes("cards.scryfall.io/png/")),{},{timeout:20000});
  await page.waitForTimeout(500);
  assert.equal(await old.evaluate(el=>el.isConnected),true,"early native cancel cannot replace the exact bitmap");
  assert.equal(await page.evaluate(()=>window.__nativeHoldStyleWrites),0,"no image repaint during the native snapshot");
  assert.deepEqual(await full.boundingBox(),rect);
  assert.deepEqual(await full.evaluate(img=>({style:img.getAttribute("style"),radius:getComputedStyle(img).borderRadius,rim:getComputedStyle(img).boxShadow})),initial);
  await full.evaluate(img=>{
    window.__nativeHoldObserver.disconnect();
    for(const type of ["pointerdown","pointerup"])img.dispatchEvent(new PointerEvent(type,{pointerId:92,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
  });
  await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.naturalWidth===745,{},{timeout:20000});
  assert.deepEqual(await full.boundingBox(),rect,"decoded transparent source keeps frame geometry");
  const settled=await full.elementHandle();
  for(let repetition=0;repetition<2;repetition++){
    await full.evaluate(img=>{
      window.__nativeHoldStyleWrites=0;
      window.__nativeHoldObserver=new MutationObserver(changes=>{window.__nativeHoldStyleWrites+=changes.length});
      window.__nativeHoldObserver.observe(img,{attributes:true,attributeFilter:["style","src","class"]});
      img.dispatchEvent(new PointerEvent("pointerdown",{pointerId:93,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
    });
    await page.waitForTimeout(450);
    await full.evaluate(img=>img.dispatchEvent(new PointerEvent("pointerup",{pointerId:93,pointerType:"touch",bubbles:true,clientX:100,clientY:200})));
    await page.waitForTimeout(100);
    assert.equal(await settled.evaluate(el=>el.isConnected),true,"repeated long press retains the same exact image");
    assert.equal(await page.evaluate(()=>window.__nativeHoldStyleWrites),0,"stationary completed hold cannot start an app repaint");
    assert.deepEqual(await full.boundingBox(),rect);
    await page.evaluate(()=>window.__nativeHoldObserver.disconnect());
  }
  assert.equal(await full.evaluate(img=>img.dispatchEvent(new PointerEvent("contextmenu",{pointerType:"touch",bubbles:true,cancelable:true}))),true,"native card save/copy/share must remain available");
  await page.getByRole("button",{name:"Close enlarged card"}).tap();
  await full.waitFor({state:"detached"});
  await context.close();
 }finally{releasePNG();await browser.close();await host.close();}
 console.log("Native-card early cancellation, repeated no-repaint hold, exact geometry and native menu admission passed");
})().catch(error=>{console.error(error);process.exitCode=1});
