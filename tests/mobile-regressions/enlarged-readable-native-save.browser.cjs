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
// A provider can return a tiny decoded raster even at its "large" URL.
// Enlarged viewer must use the exact readable source; an app-painted white
// rim must not be part of the real native-save image.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),engine=process.env.EVERCRAFT_QA_ENGINE;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Readable full scan QA");
  const tiny=rasterCard(146),png=rasterCard(745,true);
  let pngRequests=0;
  await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="cards.scryfall.io"){
      if(url.pathname.startsWith("/png/")){pngRequests++;return route.fulfill({body:png,contentType:"image/png"});}
      return route.fulfill({body:tiny,contentType:"image/png"});
    }
    if(url.origin===new URL(host.base).origin){
      if(/\/img\/(?:t\/)?sol-ring(?:-lg)?\.webp$/.test(url.pathname))
        return route.fulfill({body:tiny,contentType:"image/png"});
      return route.continue();
    }
    return route.fulfill({status:404,body:"{}",contentType:"application/json",headers:{"access-control-allow-origin":"*"}});
  });
  const page=await context.newPage();await page.goto(host.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
  const tile=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
  await tile.waitFor();await tile.scrollIntoViewIfNeeded();await tile.tap({force:true});
  const center=page.locator(".viewer .slot:not(.side) .slide");
  await center.waitFor();
  await page.evaluate(()=>{
    window.ecEnlargedWidths=[];
    new MutationObserver(()=>{
      const img=document.querySelector(".lb .lb-img:not([aria-hidden])");
      if(img?.complete&&img.naturalWidth)window.ecEnlargedWidths.push(img.naturalWidth);
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","src"]});
  });
  await center.tap({force:true});
  const full=page.locator(".lb .lb-img:not([aria-hidden])");
  await full.waitFor({timeout:25000});
  await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.naturalWidth===745,{},{timeout:25000});
  assert(pngRequests>0);
  const widths=await page.evaluate(()=>window.ecEnlargedWidths);
  assert(widths.every(width=>width>=488),"no tiny decoded scan was mounted in the enlarged viewer: "+widths);
  const before=await full.evaluate(img=>({rim:getComputedStyle(img).boxShadow,outline:getComputedStyle(img).outlineStyle,
    tap:getComputedStyle(img).webkitTapHighlightColor,src:img.currentSrc}));
  assert.equal(before.rim,"none");assert.equal(before.outline,"none");assert.equal(before.tap,"rgba(0, 0, 0, 0)");
  assert.match(before.src,/\/png\/front\//);
  const box=await full.boundingBox();
  await full.evaluate(img=>img.dispatchEvent(new PointerEvent("pointerdown",{pointerId:9,pointerType:"touch",bubbles:true,clientX:150,clientY:300})));
  await page.waitForTimeout(500);
  await full.evaluate(img=>img.dispatchEvent(new PointerEvent("pointercancel",{pointerId:9,pointerType:"touch",bubbles:true,clientX:150,clientY:300})));
  assert.equal(await full.evaluate(img=>img.dispatchEvent(new PointerEvent("contextmenu",{pointerType:"touch",bubbles:true,cancelable:true}))),true,"native save/copy/share remains admitted");
  assert.deepEqual(await full.boundingBox(),box);
  assert.equal(await full.evaluate(img=>getComputedStyle(img).boxShadow),"none","no app-painted white edge during hold");
  await page.getByRole("button",{name:"Close enlarged card"}).tap();await full.waitFor({state:"detached"});
  await context.close();
 }finally{await browser.close();await host.close()}
 console.log("Exact readable PNG recovery with no enlarged native-snapshot rim PASS");
})().catch(error=>{console.error(error);process.exitCode=1});
