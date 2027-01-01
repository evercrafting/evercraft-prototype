const assert=require("node:assert/strict");
const {deflateSync}=require("node:zlib");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
function raster(width){
 const height=Math.round(width*1.39),data=Buffer.alloc((width*4+1)*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*(width*4+1)+x*4+1;
  data[i]=42;data[i+1]=94;data[i+2]=72;data[i+3]=255;
 }
 function chunk(name,body){
  const payload=Buffer.concat([Buffer.from(name),body]);let crc=0xffffffff;
  for(const byte of payload){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const head=Buffer.alloc(4),tail=Buffer.alloc(4);
  head.writeUInt32BE(body.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([head,payload,tail]);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(data)),chunk("IEND",Buffer.alloc(0))]);
}
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block"});
  await useLocalLibrary(context,"Fullscreen artwork ownership QA");
  const regular=raster(672),native=raster(745);
  await context.route(url=>url.origin!==new URL(host.base).origin,route=>{
   const url=new URL(route.request().url());
   return url.hostname==="cards.scryfall.io"?route.fulfill({contentType:"image/png",body:url.pathname.startsWith("/png/")?native:regular}):
    route.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
  });
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"?test=#/list/gisa",{waitUntil:"domcontentloaded"});
  const tile=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
  // Locator.tap scrolls and re-resolves the exact role when the initial deck
  // hydration replaces a tile. Do not retain a separate transient element.
  await tile.tap({timeout:20000});
  const center=page.locator(".viewer .slot:not(.side) .slide");
  const full=page.locator(".lb .lb-img:not([aria-hidden])");
  await center.waitFor();
  await page.waitForFunction(()=>{const image=document.querySelector(".viewer .slot:not(.side) .hi.on");return image?.complete&&image.naturalWidth>0;});
  // Prime the exact visible rendition before opening. A native PNG may also
  // be warmed by the normal route. Either decoded display node is exclusive.
  await page.evaluate(async()=>{
   const image=document.querySelector(".viewer .slot:not(.side) .hi.on");
   await window.__ec.loadImg(image.dataset.viewerArt||image.getAttribute("src"),true);
  });
  await center.tap({force:true});await full.waitFor();
  const settle=()=>page.waitForFunction(()=>{
   const view=window.__ec.LB();
   return view?.phase==="open"&&!view.slide&&!view.artSettle&&view.requestedIndex==null&&!view.dragging&&
     !view.queuedSteps?.length&&view.img.isConnected&&view.img.complete&&view.img.naturalWidth>0&&
     view.img.parentNode===view.d.querySelector(".lb-stage")&&
     Math.abs(view.img.getBoundingClientRect().left-view.f.x)<2;
  },{},{timeout:20000});
  await settle();
  // This is the cache-alias failure, not merely an image-presence check.
  // A live bitmap must never be returned by the preload cache under any URL.
  const ownership=await page.evaluate(async()=>{
   const view=window.__ec.LB(),active=view.img,source=view.lo;
   const cached=await window.__ec.loadImg(source,true);
   return {same:cached===active,connected:cached.isConnected,src:cached.getAttribute("src"),source};
  });
  assert(!ownership.same&&!ownership.connected,"active fullscreen bitmap must not be a mutable cache entry");
  assert.equal(ownership.src,ownership.source);
  const initial=await page.evaluate(()=>window.__ec.LB().i);
  const direction=await page.evaluate(()=>{const v=window.__ec.LB();return v.i+3<v.list.length?1:-1;});
  let pointer=100;
  async function swipe(step){
   await page.evaluate(async({step,pointer})=>{
    const v=window.__ec.LB(),stage=v.d.querySelector(".lb-stage");
    const x=195,y=400,dx=-step*138;
    const event=(type,offset)=>new PointerEvent(type,{pointerId:pointer,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,clientX:x+offset,clientY:y});
    v.img.dispatchEvent(event("pointerdown",0));
    for(const offset of [dx*.35,dx*.72,dx]){
     stage.dispatchEvent(event("pointermove",offset));
     await new Promise(requestAnimationFrame);
    }
    stage.dispatchEvent(event("pointerup",dx));
   },{step,pointer:++pointer});
  }
  const check=async index=>{
   await settle();
   const state=await page.evaluate(()=>{
    const v=window.__ec.LB(),img=v.img;
    return {i:v.i,slug:v.c.s,expected:v.list[v.i],visible:getComputedStyle(img).visibility,opacity:+getComputedStyle(img).opacity,
     active:v.d.querySelectorAll(".lb-img:not([aria-hidden])").length,source:img.getAttribute("src"),logical:v.lo};
   });
   assert.equal(state.i,index);assert.equal(state.slug,state.expected);
   assert.equal(state.visible,"visible");assert(state.opacity>.98);assert.equal(state.active,1);
   assert.equal(state.source,state.logical);
  };
  for(let cycle=0;cycle<2;cycle++){
   for(const step of [direction,direction,direction,-direction,-direction,-direction]){
    const index=await page.evaluate(()=>window.__ec.LB().i);
    await swipe(step);await check(index+step);
   }
   await check(initial);
  }
  // Navigate back to a different committed card, then return mid-lifecycle
  // to the detail view. The same decoded face must own the visible slot.
  await swipe(direction);await check(initial+direction);
  const expected=await page.evaluate(()=>window.__ec.LB().c.s);
  await page.getByRole("button",{name:"Close enlarged card"}).tap();
  await full.waitFor({state:"detached"});
  await page.waitForFunction(slug=>{
   const slot=document.querySelector(".viewer .slot:not(.side)"),img=slot?.querySelector(".hi.on");
   return slot?.dataset.s===slug&&img?.isConnected&&img.complete&&img.naturalWidth>0&&getComputedStyle(img).visibility==="visible";
  },expected,{timeout:20000});
  // Recycle regular viewer slots, then reopen the returned card and repeat.
  const previous=page.getByRole("button",{name:direction===1?"Previous card":"Next card",exact:true});
  const next=page.getByRole("button",{name:direction===1?"Next card":"Previous card",exact:true});
  // Stretch the carousel slide so the reopen tap always happens mid-slide,
  // the state in which Playwright's tap used to scroll the carousel sideways.
  await page.evaluate(()=>{const orig=Element.prototype.animate;Element.prototype.animate=function(keyframes,options){if(this.id==="track"&&options&&typeof options==="object")options={...options,duration:1500};return orig.call(this,keyframes,options)};});
  await previous.tap();await page.waitForTimeout(220);await next.tap();await page.waitForTimeout(220);
  // The arrow navigation slides the track for 185ms. While that slide is
  // still running, the center card can extend past the viewport edge, and
  // Playwright's tap scrolls the overflow-hidden carousel sideways to reveal
  // it. That scroll drags the Next arrow under the tap point, so the tap
  // pages forward instead of reopening the card. Wait for the slide to finish
  // and the center card to sit fully inside the unscrolled carousel first.
  await page.waitForFunction(()=>{
   const car=document.getElementById("car"),track=document.getElementById("track"),slot=document.querySelector(".viewer .slot:not(.side) .slide");
   if(!car||!track||!slot||car.scrollLeft!==0||window.__ec.V.slide)return false;
   if(track.getAnimations().some(animation=>animation.playState==="running"||animation.playState==="pending"))return false;
   const rect=slot.getBoundingClientRect();
   return rect.width>0&&rect.left>=0&&rect.right<=innerWidth;
  },{},{timeout:20000});
  await center.tap({force:true});
  const carouselScroll=await page.evaluate(()=>document.getElementById("car")?.scrollLeft);
  assert.equal(carouselScroll,0,"reopening the card must not scroll the carousel sideways");
  assert.equal(await page.evaluate(()=>window.__ec.V.i),initial+direction,"reopening tap must not page to the next card");
  await full.waitFor();await settle();
  await check(initial+direction);
  await page.getByRole("button",{name:"Close enlarged card"}).tap();await full.waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  await context.close();
 }finally{await browser.close();await host.close();}
 console.log("Fullscreen reopen during a slowed carousel slide keeps the carousel unscrolled and reopens the same card");
})().catch(error=>{console.error(error);process.exitCode=1});
