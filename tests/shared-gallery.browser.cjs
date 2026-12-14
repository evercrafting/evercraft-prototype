const a=require('node:assert/strict'),{chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT);
const {PNG}=require(process.env.EVERCRAFT_PNGJS||'pngjs');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 try{for(const engine of (process.env.EVERCRAFT_QA_ENGINE==="webkit"?[webkit]:process.env.EVERCRAFT_QA_ENGINE==="chromium"?[chromium]:[chromium,webkit])){
 const br=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox'],ignoreDefaultArgs:['--disable-dev-shm-usage']}:{});try{
 const ctx=await br.newContext({...devices[engine===chromium?'Pixel 7':'iPhone 13'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await useLocalLibrary(ctx,'Premium viewer QA');
 const origin=new URL(host.base).origin;
 await ctx.route('**/*',r=>{const url=new URL(r.request().url());return url.origin===origin?r.continue():url.hostname==='cards.scryfall.io'?r.fulfill({path:'img/sol-ring.webp',contentType:'image/webp'}):r.abort();});
 const p=await ctx.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
 const tile=p.getByRole('button',{name:/^Sol Ring.*open card detail/i});
 await tile.tap({force:true});
 const viewer=p.locator('.viewer .slot:not(.side) .hi.on').first();
 await viewer.waitFor(); await viewer.evaluate(i=>i.decode());
 const shot=await viewer.evaluate(i=>({src:i.currentSrc,data:i.dataset.viewerArt}));
 await viewer.tap({force:true});
 const dlg=p.getByRole('dialog',{name:'Enlarged card: Sol Ring'});
 await dlg.waitFor().catch(async e=>{console.error(shot,errors,await p.locator('.viewer').count(),await p.locator('.toast').allTextContents());throw e;});
 const att=await dlg.locator('canvas.lb-atmosphere').evaluate(c=>({hidden:c.hidden,w:c.width,h:c.height,bg:getComputedStyle(c.parentElement).backgroundColor,opacity:getComputedStyle(c.parentElement).opacity,src:new URL(c.__artSource,location.href).href}));
 const foreground=await dlg.locator(".lb-img").evaluate(i=>i.currentSrc);
 a.equal(att.hidden,false);a.equal(att.src,foreground);
 a.match(foreground,/\/img\/sol-ring(?:-lg)?\.webp$/);
 a.deepEqual([att.w,att.h,att.bg,att.opacity],[36,48,'rgb(20, 20, 20)','1']);
 // Real pixel regression: an adjacent high-contrast screen is visible below this
 // modal in the original pull, even though the original resting shade is opaque.
 const probes=[{x:96,y:3,width:24,height:15},{x:1,y:300,width:12,height:70},{x:377,y:300,width:12,height:70}];
 async function pixels(){
   const shot=PNG.sync.read(await p.screenshot({scale:"css"}));
   return probes.map(({x,y,width,height})=>Buffer.concat(Array.from({length:height},(_,n)=>{
     const start=((y+n)*shot.width+x)*4;return shot.data.subarray(start,start+width*4);
   })));
 }
 await dlg.evaluate(el=>{
   const under=document.createElement("div");under.id="viewer-focus-probe";
   under.style.cssText="position:fixed;inset:0;pointer-events:none;background:#ff00d9";
   under.style.zIndex=getComputedStyle(el).zIndex;
   el.before(under);
 });
 const compare=async label=>{
   await p.locator("#viewer-focus-probe").evaluate(el=>el.style.background="#ff00d9");
   const magenta=await pixels();
   await p.locator("#viewer-focus-probe").evaluate(el=>el.style.background="#22faef");
   const aqua=await pixels();
   a.deepEqual(aqua.map((v,i)=>v.equals(magenta[i])),[true,true,true],label+" exposed the changing page at the top/sides");
 };
 await compare("resting");
 await p.emulateMedia({reducedMotion:"no-preference"});
 const event=(type,dy)=>dlg.evaluate((el,{type,dy})=>el.dispatchEvent(new PointerEvent(type,{pointerType:"touch",pointerId:21,isPrimary:true,bubbles:true,cancelable:true,clientX:175,clientY:200+dy})),{type,dy});
 await event("pointerdown",0);await event("pointermove",70);
 await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector(".lb-bg")).opacity)<.9);
 await compare("in-progress pull");
 await event("pointercancel",70);
 await p.waitForFunction(()=>!document.querySelector(".lb").classList.contains("is-card-pulling"));
 await compare("cancelled pull restored");
 const paint=await dlg.evaluate(el=>{
   const foreground=el.querySelector(".lb-img"),close=el.querySelector(".lb-x"),texture=el.querySelector(".lb-atmosphere");
   return [getComputedStyle(foreground).filter,getComputedStyle(close).filter,getComputedStyle(close).backdropFilter,
     getComputedStyle(texture).transform,getComputedStyle(el.querySelector(".lb-bg"),"::after").backgroundImage.includes("radial-gradient")];
 });
 a.deepEqual(paint,["none","none","none","matrix(1.22, 0, 0, 1.22, 0, 0)",true]);
 const neutral=await dlg.locator(".lb-atmosphere").evaluate(c=>{c.hidden=true;return getComputedStyle(c.parentElement).backgroundColor});
 a.equal(neutral,"rgb(20, 20, 20)");
 await compare("neutral fallback");
 await p.locator("#viewer-focus-probe").evaluate(el=>el.remove());
 await p.emulateMedia({reducedMotion:"reduce"});
 if(engine===webkit)await p.screenshot({path:'/tmp/ec-gallery-open-webkit.png',scale:'css'});
 await dlg.getByRole('button',{name:'Close enlarged card'}).tap();
 await dlg.waitFor({state:'detached'});
 a.deepEqual(errors,[]);
 console.log(engine.name(),'390px exact foreground, isolated top and sides at rest, pull, cancel and fallback PASS');
 }finally{await br.close()}
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
