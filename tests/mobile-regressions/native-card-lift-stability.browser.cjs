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
// Synthetic pointer cancellation reproduces the web-owned part of the
// native image lift. OS chrome/animation itself requires a physical iPhone.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const engine=process.env.EVERCRAFT_QA_ENGINE;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 let releasePNG;
 const ready=new Promise(resolve=>releasePNG=resolve);
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Native lift QA");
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
  assert.equal(await full.evaluate(img=>getComputedStyle(img).webkitTapHighlightColor),"rgba(0, 0, 0, 0)");
  await full.evaluate(img=>{
    img.dispatchEvent(new PointerEvent("pointerdown",{pointerId:91,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
  });
  await page.waitForTimeout(350);
  await full.evaluate(img=>{
    assertNativeMenu();
    img.dispatchEvent(new PointerEvent("pointercancel",{pointerId:91,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
    function assertNativeMenu(){if(!img.dispatchEvent(new PointerEvent("contextmenu",{pointerType:"touch",bubbles:true,cancelable:true})))throw Error("Native card actions were suppressed");}
  });
  releasePNG();
  // Wait for the actual decoded PNG without releasing the native-lift owner.
  await page.waitForFunction(()=>Array.from(performance.getEntriesByType("resource")).some(r=>r.name.includes("cards.scryfall.io/png/")),{},{timeout:20000});
  await page.waitForTimeout(500);
  assert.equal(await old.evaluate(el=>el.isConnected),true,"native lift cannot replace the card underneath OS menu");
  assert.deepEqual(await full.boundingBox(),rect);
  await full.evaluate(img=>{
    for(const type of ["pointerdown","pointerup"])img.dispatchEvent(new PointerEvent(type,{pointerId:92,pointerType:"touch",bubbles:true,clientX:100,clientY:200}));
  });
  await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.naturalWidth===745,{},{timeout:20000});
  assert.deepEqual(await full.boundingBox(),rect,"decoded transparent source keeps frame geometry");
  assert.equal(await full.evaluate(img=>img.dispatchEvent(new PointerEvent("contextmenu",{pointerType:"touch",bubbles:true,cancelable:true}))),true);
  await page.getByRole("button",{name:"Close enlarged card"}).tap();
  await full.waitFor({state:"detached"});
  await context.close();
 }finally{releasePNG();await browser.close();await host.close();}
 console.log("Native-card lift bitmap identity, transparent source recovery and native menu admission passed");
})().catch(error=>{console.error(error);process.exitCode=1});
