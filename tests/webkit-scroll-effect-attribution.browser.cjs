/* Local-only, reversible WebKit rendering attribution. Native wheel timings
 * at matched geometry. These CSS isolates are not production UI proposals. */
const assert=require("node:assert/strict");
const {webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const headed=process.env.EC_QA_HEADED==="1";
const quantile=(values,p)=>{const s=[...values].sort((a,b)=>a-b);return s.length?s[Math.max(0,Math.ceil(p*s.length)-1)]:null};
async function begin(page,ms=700){
 await page.evaluate(ms=>{
  const clock=window.__layerFrames={samples:[],done:false},start=performance.now();
  function tick(t){clock.samples.push(t);if(performance.now()-start>=ms)clock.done=true;else requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
 },ms);
 return async()=>{
  await page.waitForFunction(()=>window.__layerFrames?.done,{},{timeout:8000,polling:100});
  const samples=await page.evaluate(()=>window.__layerFrames.samples);
  const gaps=samples.slice(1).map((n,i)=>n-samples[i]);
  return {frames:gaps.length,median:quantile(gaps,.5),p95:quantile(gaps,.95),max:gaps.length?Math.max(...gaps):null,gaps50:gaps.filter(n=>n>50).length};
 };
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await webkit.launch({headless:!headed});
 try{
  const ctx=await browser.newContext({...devices["Desktop Safari"],viewport:{width:390,height:650},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"WebKit layer attribution");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  // Test-only capture: suppress application scroll observers, NOT native
  // scroll. Start above the chrome threshold in every variant so the
  // header remains in the same approved scrolled material during sampling.
  await ctx.addInitScript(()=>{
   window.__suppressAppScrollQA=false;
   window.addEventListener("scroll",event=>{
    if(window.__suppressAppScrollQA&&event.target===document.querySelector("#app>main.screen"))event.stopImmediatePropagation();
   },{capture:true,passive:true});
  });
  const p=await ctx.newPage();
  const pane=p.locator("#app>main.screen");
  const routes=headed?["#/decks"]:["#/cards","#/decks","#/list/gisa"];
  for(const route of routes){
   await p.goto(host.base+route);await pane.waitFor();
   await p.waitForFunction(()=>typeof commanderArtworkStartup==="undefined"||!commanderArtworkStartup&&!commanderArtworkRefresh,{},{timeout:6000,polling:200}).catch(()=>{});
   await p.evaluate(async()=>{await document.fonts?.ready});
   await p.waitForTimeout(450);
   const geom=()=>pane.evaluate(el=>({range:el.scrollHeight-el.clientHeight,width:el.clientWidth,height:el.clientHeight,rect:el.getBoundingClientRect().toJSON()}));
   const base=await geom();
   assert(base.range>100,"fixture must have usable scroll range");
   await p.mouse.move(base.rect.left+base.rect.width/2,base.rect.top+base.rect.height/2);
   const effects=await pane.evaluate(main=>{
    const marked=[],inventory=[];
    for(const el of [main,...main.querySelectorAll("*")]){
     const r=el.getBoundingClientRect();
     if(r.width<1||r.height<1)continue;
     for(const pseudo of ["","::before","::after"]){
      const cs=getComputedStyle(el,pseudo||null);
      if(pseudo&&(cs.content==="none"||cs.content==="normal"))continue;
      const bg=cs.backgroundImage,gradient=bg.includes("gradient(");
      const hasFilter=cs.filter!=="none",shadow=cs.boxShadow!=="none",textShadow=cs.textShadow!=="none",mask=(cs.maskImage||cs.webkitMaskImage||"none")!=="none";
      if(gradient){
       const key=pseudo==="::before"?"data-qa-grad-before":pseudo==="::after"?"data-qa-grad-after":"data-qa-grad-self";
       el.setAttribute(key,"");marked.push({el,key});
      }
      if(gradient||hasFilter||shadow||textShadow||mask||bg!=="none"){
       inventory.push({el:el.tagName+"."+String(el.className?.baseVal||el.className||"").slice(0,110),pseudo,area:Math.round(r.width*r.height),
        gradient,background:bg.slice(0,220),filter:cs.filter,boxShadow:cs.boxShadow.slice(0,100),textShadow:cs.textShadow.slice(0,100),mask});
      }
     }
    }
    const gradientSelector="[data-qa-grad-self],[data-qa-grad-before]::before,[data-qa-grad-after]::after";
    inventory.sort((a,b)=>b.area-a.area);
    return {gradientCount:marked.length,gradientSelector,inventory:inventory.slice(0,24)};
   });
   console.log("WEBKIT_EFFECT_INVENTORY",JSON.stringify({route,headed,...effects}));
   const scope="#app>main.screen *,#app>main.screen *::before,#app>main.screen *::after";
   const variants=[
     ["baseline",null],
     ["background-image-off",scope+"{background-image:none!important}"],
     ["gradient-only-off",effects.gradientSelector+"{background-image:none!important}"],
     ["gradient-layer-hint",effects.gradientSelector+"{will-change:transform!important}"],
     ["box-shadow-off",scope+"{box-shadow:none!important}"],
     ["text-shadow-off",scope+"{text-shadow:none!important}"],
     ["filter-off",scope+"{filter:none!important}"],
     ["mask-off",scope+"{-webkit-mask-image:none!important;mask-image:none!important}"],
     ["all-effects-off",scope+"{box-shadow:none!important;text-shadow:none!important;filter:none!important;background-image:none!important;-webkit-mask-image:none!important;mask-image:none!important}"],
     ["restored",null]
   ];
   for(const [variant,css] of variants){
    const style=css?await p.addStyleTag({content:css}):null;
    try{
     await p.evaluate(()=>{window.__suppressAppScrollQA=false});
     await pane.evaluate(el=>{el.scrollTop=12});await p.waitForTimeout(260);
     await p.evaluate(suppress=>{window.__suppressAppScrollQA=suppress},variant==="app-scroll-listeners-suppressed");
     const dimensions=await geom();
     if(dimensions.range!==base.range||dimensions.width!==base.width||dimensions.height!==base.height){
       console.log("WEBKIT_EFFECT_GEOMETRY_CHANGED",JSON.stringify({route,variant,base:base.range,range:dimensions.range}));continue;
     }
     const sample=await begin(p);
     await p.mouse.wheel(0,Math.min(320,dimensions.range));
     const timing=await sample(),moved=await pane.evaluate(el=>el.scrollTop);
     assert(moved>17,"diagnostic must genuinely move "+route+" "+variant);
     console.log("WEBKIT_EFFECT_SAMPLE",JSON.stringify({route,variant,headed,moved,range:dimensions.range,...timing}));
    }finally{await p.evaluate(()=>{window.__suppressAppScrollQA=false});if(style)await style.evaluate(el=>el.remove())}
   }
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
