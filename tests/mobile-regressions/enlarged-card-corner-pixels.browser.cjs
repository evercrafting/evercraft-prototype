const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"Enlarged card corner QA");
  // The actual viewer must finish its normal decoded-art handoff before
  // installing the controlled white-backed scan. Keep external traffic
  // deterministic/offline, as the existing native-art regressions do.
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
   const url=new URL(r.request().url());
   if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image")
    return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
   return r.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"?test=#/list/gisa");
  await page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap({timeout:20000});
  const viewer=page.locator(".viewer");
  await viewer.waitFor();
  const center=viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide');
  await page.waitForFunction(()=>!document.querySelector('.viewer.decklist-shared-transition')&&document.querySelector('.slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth);
  await center.tap({force:true});
  const full=page.locator(".lb[role=dialog]");await full.waitFor();
  await page.waitForFunction(()=>window.__ec.LB()?.phase==="open"&&!window.__ec.LB().artSettle);
  const card=full.locator(".lb-img:not([aria-hidden])");
  // Only replace the bitmap in the mounted real viewer with a deterministic
  // opaque, white-backed scan. The center represents a genuine printed white
  // border; white exterior pixels must not be visible after any handoff.
  await card.evaluate(async img=>{
   const canvas=document.createElement("canvas");canvas.width=745;canvas.height=1040;
   const c=canvas.getContext("2d");
   c.fillStyle="#fff";c.fillRect(0,0,745,1040);
   c.fillStyle="#392d22";c.beginPath();c.roundRect(0,0,745,1040,45);c.fill();
   c.fillStyle="#fff";c.fillRect(300,4,145,12);
   img.src=canvas.toDataURL();await img.decode();
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  const sample=async label=>{
   const box=await card.boundingBox(),style=await card.evaluate(e=>({clip:getComputedStyle(e).clipPath,src:e.src}));
   assert(style.src.startsWith("data:image/png"),"the exact fixture must remain mounted");
   assert.notEqual(style.clip,"none","independent compositor-safe clipping: "+label);
   const screenshot=await page.screenshot({scale:"css"});
   // Decode via the browser canvas, as the existing density regression does.
   // No external PNG parser is required by either protected mobile profile.
   const pixels=await page.evaluate(async ({data,box})=>{
    const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
    const canvas=document.createElement("canvas");canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
    const p=ctx.getImageData(0,0,img.width,img.height);
    const bright=(x,y)=>{const i=(y*p.width+x)*4;return Math.min(p.data[i],p.data[i+1],p.data[i+2])>175};
    const rx=box.width*.06,ry=box.height*.044,corners=[];
    for(const right of [false,true])for(const bottom of [false,true]){
     let exposed=0,tested=0;
     for(let dx=1;dx<rx;dx++)for(let dy=1;dy<ry;dy++){
      if(Math.hypot((dx+.5-rx)/rx,(dy+.5-ry)/ry)<1.12)continue;
      const x=Math.floor(right?box.x+box.width-1-dx:box.x+dx),y=Math.floor(bottom?box.y+box.height-1-dy:box.y+dy);
      if(x>=0&&y>=0&&x<p.width&&y<p.height){tested++;if(bright(x,y))exposed++}
     }
     corners.push({right,bottom,tested,exposed});
    }
    return {corners,interior:bright(Math.floor(box.x+box.width/2),Math.floor(box.y+box.height*10/1040))};
   },{data:screenshot.toString("base64"),box});
   for(const corner of pixels.corners)assert(corner.tested>6&&corner.exposed===0,JSON.stringify({label,...corner}));
   assert(pixels.interior,"intentional interior white print preserved: "+label);
   return box;
  };
  const initial=await sample("settled");
  const touch=type=>card.evaluate((img,type)=>{
   const r=img.getBoundingClientRect();
   img.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:"touch",pointerId:41,isPrimary:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));
  },type);
  await touch("pointerdown");await sample("held");
  await page.waitForTimeout(350);
  await sample("long hold");await touch("pointercancel");
  await sample("native-style interrupted hold");
  await touch("pointerdown");await touch("pointerup");
  const resumed=await sample("fresh tap");
  assert(Math.abs(resumed.width-initial.width)<1&&Math.abs(resumed.height-initial.height)<1,"no scan geometry changes");
  await full.getByRole("button",{name:"Close enlarged card"}).tap();
  await full.waitFor({state:"detached"});
  assert.equal(await page.locator(".lb-img").count(),0,"no ghost raster remains after return");
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log("PASS",wk?"webkit":"chromium","corner pixels across stationary hold, cancellation and return (app-owned; native OS overlay requires physical device)");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
