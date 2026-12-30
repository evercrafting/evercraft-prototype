const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
// Real Blue Elemental Blast (A25 #43) scans. The JPG tiers bake opaque white
// pixels into the square corners outside the printed rounded card; the PNG has
// transparent corners. Jonathan's physical iPhone recording showed those four
// white corner wedges while a card was open/held after #1131, whose CSS clip
// cannot change the bitmap an OS touch-lift snapshots. This regression reads
// the raw bitmap of the mounted enlarged <img>, independent of CSS clipping.
const fixture=name=>fs.readFileSync(path.join(__dirname,"..","fixtures","corner-scans",name));
const JPG={large:fixture("beb-large.jpg"),normal:fixture("beb-normal.jpg")};
const PNG=fixture("beb-png.png");

async function bitmapCorners(page){
 return page.evaluate(async()=>{
  const img=document.querySelector(".lb .lb-img:not([aria-hidden])");
  if(!img)return null;
  const src=img.currentSrc||img.src;
  const blob=await (await fetch(src)).blob();
  const bitmap=await createImageBitmap(blob);
  const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(bitmap,0,0);
  const w=canvas.width,h=canvas.height,r=w*.046,limit=Math.ceil(r)+1;
  const corners=[];
  for(const [sx,sy] of [[1,1],[-1,1],[1,-1],[-1,-1]]){
   let opaque=0;
   const x0=sx>0?0:w-limit,y0=sy>0?0:h-limit;
   const data=ctx.getImageData(x0,y0,limit,limit).data;
   for(let y=0;y<limit;y++)for(let x=0;x<limit;x++){
    const px=sx>0?x:limit-1-x,py=sy>0?y:limit-1-y;
    if(px+.5<r&&py+.5<r&&Math.hypot(r-px-.5,r-py-.5)>r+1&&data[(y*limit+x)*4+3]>200)opaque++;
   }
   corners.push(opaque);
  }
  // Printed border just inside the corner arc must stay opaque.
  const inside=[...ctx.getImageData(Math.round(w*.06),Math.round(w*.06),1,1).data];
  return {src:src.replace(/^.*\/(png|large|normal)\//,"$1/").slice(0,48),blob:src.startsWith("blob:"),w,h,corners,insideAlpha:inside[3]};
 });
}
async function screenCorners(page){
 let box=null;
 try{box=await page.locator(".lb .lb-img:not([aria-hidden])").first().boundingBox({timeout:1000})}catch{return null}
 if(!box)return null;
 const shot=await page.screenshot({scale:"css"});
 return page.evaluate(async({data,box})=>{
  const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
  const canvas=document.createElement("canvas");canvas.width=img.width;canvas.height=img.height;
  const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
  const p=ctx.getImageData(0,0,img.width,img.height).data;
  const bright=(x,y)=>{const i=(Math.round(y)*img.width+Math.round(x))*4;return Math.min(p[i],p[i+1],p[i+2])>175};
  const rx=box.width*.046,corners=[];
  for(const right of [false,true])for(const bottom of [false,true]){
   let exposed=0;
   for(let dx=0;dx<rx;dx++)for(let dy=0;dy<rx;dy++){
    if(Math.hypot(rx-dx-.5,rx-dy-.5)<rx+1.5)continue;
    const x=right?box.x+box.width-1-dx:box.x+dx,y=bottom?box.y+box.height-1-dy:box.y+dy;
    if(x>=0&&y>=0&&x<img.width&&y<img.height&&bright(x,y))exposed++;
   }
   corners.push(exposed);
  }
  return corners;
 },{data:shot.toString("base64"),box});
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const engine=wk?"webkit":"chromium";
 try{
  for(const mode of ["jpg-only","png"]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
   await useLocalLibrary(ctx,"Corner bitmap QA");
   await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
    const url=new URL(r.request().url());
    const cors={"access-control-allow-origin":"*"};
    if(url.hostname==="cards.scryfall.io"){
     if(url.pathname.startsWith("/png/"))return mode==="png"?r.fulfill({body:PNG,contentType:"image/png",headers:cors}):r.abort();
     const tier=url.pathname.startsWith("/large/")?"large":"normal";
     return r.fulfill({body:JPG[tier],contentType:"image/jpeg",headers:cors});
    }
    return r.fulfill({status:404,contentType:"application/json",body:"{}",headers:cors});
   });
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(host.base+"?test=#/list/gisa");
   const opener=page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).first();
   await opener.waitFor({timeout:20000});await page.waitForTimeout(500);
   await opener.tap();
   const viewer=page.locator(".viewer");await viewer.waitFor();
   await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition")&&document.querySelector('.viewer .slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth,{},{timeout:20000});
   await page.waitForTimeout(500);
   const enlarge=viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide').first();
   await enlarge.tap();
   const full=page.locator(".lb[role=dialog]");await full.waitFor();
   const samples=[];
   const check=async label=>{
    const bitmap=await bitmapCorners(page);
    assert(bitmap,label+": enlarged image mounted");
    assert(bitmap.corners.every(n=>n===0),mode+" "+label+": raw enlarged bitmap still has opaque corner pixels "+JSON.stringify(bitmap));
    assert.equal(bitmap.insideAlpha,255,mode+" "+label+": printed card border stays opaque");
    const screen=await screenCorners(page);
    if(screen)assert(screen.every(n=>n===0),mode+" "+label+": white corner pixels on screen "+JSON.stringify(screen));
    samples.push({label,...bitmap,screen});
   };
   // Opening frames, then settled.
   for(const [label,wait] of [["opening 80ms",80],["opening 250ms",170],["opening 600ms",350],["settled",1400]]){
    await page.waitForTimeout(wait);
    if(await page.locator(".lb .lb-img:not([aria-hidden])").count())await check(label);
   }
   await page.waitForFunction(()=>window.__ec.LB()?.phase==="open"&&!window.__ec.LB().artSettle);
   await check("open");
   const card=full.locator(".lb-img:not([aria-hidden])").first();
   const touch=(type)=>card.evaluate((img,type)=>{
    const r=img.getBoundingClientRect();
    img.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:"touch",pointerId:41,isPrimary:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,buttons:type==="pointerdown"?1:0}));
   },type);
   await touch("pointerdown");await check("hold start");
   await page.waitForTimeout(700);await check("long hold");
   await touch("pointercancel");await page.waitForTimeout(300);await check("after native-style hold cancel");
   // Close frames.
   await full.getByRole("button",{name:"Close enlarged card"}).tap();
   for(const wait of [40,80,120]){
    await page.waitForTimeout(wait);
    if(await page.locator(".lb .lb-img:not([aria-hidden])").count())await check("closing +"+wait+"ms");
   }
   await full.waitFor({state:"detached",timeout:10000});
   assert.equal(await page.locator(".lb-img").count(),0,"no enlarged raster remains after close");
   assert.deepEqual(errors,[]);
   console.log("PASS",engine,mode,JSON.stringify(samples.map(s=>[s.label,s.blob?"blob":"origin",s.w,s.corners])));
   await ctx.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
