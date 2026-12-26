const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=path.resolve(__dirname,"../..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
const start=app.indexOf("const sharedTapControl=");
const end=app.indexOf('document.addEventListener("keydown",event=>{\n  if(event.key==="Tab")',start);
assert(start>=0&&end>start,"shared production contact controller");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const fixture=`<main id="app"><section class="home-page">
<button id="ordinary" class="btn" type="button"><span>New deck</span></button>
<a class="recent-deck" id="recent" href="#/deck/qa"><span>Deck name</span></a>
<div class="dtile" id="deck"><a class="dt-hit" href="#/deck/qa"><span>Deck</span></a></div>
<button id="discover" class="discovery-destination" type="button">Discover cards</button>
<button id="disabled" class="btn" disabled>Disabled</button>
<button id="selection" class="btn" aria-pressed="false">Choice</button>
<button id="gesture" class="btn" data-ec-motion-owned>Gesture</button>
<button id="card" class="directory-card" data-cxpick="qa">Card</button>
<div class="viewer"><button id="viewer" class="btn">Viewer</button></div>
</section></main>`;
(async()=>{
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"no-preference",serviceWorkers:"block"});
   try{
    const page=await context.newPage();
    await page.route("**/*",route=>route.abort());
    await page.setContent('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+fixture+"</body></html>");
    await page.addStyleTag({content:css});
    await page.addStyleTag({content:"#app{position:relative;display:block;width:100%;max-width:none;margin:0;overflow:visible} #app section{display:grid;gap:8px;position:relative} #app button,#recent,#deck{position:relative;display:block;width:180px;min-height:44px} .viewer{position:static!important} .dt-hit{position:static!important;display:block}"});
    await page.addScriptTag({content:'document.addEventListener("pointerdown",e=>document.documentElement.dataset.ecInputPointer=e.pointerType,{capture:true,passive:true});\n'+app.slice(start,end)});
    const result=await page.evaluate(async()=>{
     const motion=id=>document.querySelector(id).getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");
     const send=(id,type,extra={})=>document.querySelector(id).dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,isPrimary:true,pointerType:"touch",pointerId:17,button:0,clientX:50,clientY:50,...extra}));
     const result=[];
     for(const [target,visual] of [["#ordinary","#ordinary"],["#recent","#recent"],["#deck .dt-hit","#deck"],["#discover","#discover"]]){
      const face=document.querySelector(visual),child=face.firstElementChild;
      const base=face.getBoundingClientRect().width,childBase=child?.getBoundingClientRect().width;
      const admitted=send(target,"pointerdown"),animation=motion(visual);
      if(!animation)throw Error(target+" has no feedback");
      animation.currentTime=80;
      const width=face.getBoundingClientRect().width/base,childRatio=childBase?child.getBoundingClientRect().width/childBase:null;
      const frames=animation.effect.getKeyframes().map(f=>[parseFloat(f.scale),parseFloat(f.opacity)]);
      const duration=animation.effect.getTiming().duration;
      send(target,"pointerdown");
      const repeated=motion(visual),from=parseFloat(repeated.effect.getKeyframes()[0].scale);
      send(target,"pointermove",{clientX:70});
      const cancelled=!motion(visual)&&animation.playState==="idle"&&repeated.playState==="idle";
      send(target,"pointerdown");const next=motion(visual);
      send(target,"pointerup");await next.finished.catch(()=>{});
      const settled=!motion(visual)&&Math.abs(face.getBoundingClientRect().width-base)<.2;
      result.push({target,admitted,width,childRatio,frames,duration,from,cancelled,settled});
     }
     const excluded=["#disabled","#selection","#gesture","#card","#viewer"].every(id=>{send(id,"pointerdown");const absent=!motion(id);send(id,"pointercancel");return absent;});
     send("#ordinary","pointerdown");send("#ordinary","lostpointercapture");const lost=!motion("#ordinary");
     send("#ordinary","pointerdown");send("#ordinary","pointerdown",{pointerId:18,isPrimary:false});const multi=!motion("#ordinary");
     send("#ordinary","pointerdown");window.dispatchEvent(new Event("popstate"));const back=!motion("#ordinary");
     return {result,excluded,lost,multi,back};
    });
    for(const rec of result.result){
     assert(rec.admitted&&rec.cancelled&&rec.settled,JSON.stringify(rec));
     assert(Math.abs(rec.width-.97)<.012,JSON.stringify(rec));
     if(rec.childRatio!==null)assert(Math.abs(rec.childRatio-.97)<.012,JSON.stringify(rec));
     assert.deepEqual(rec.frames,[[1,1],[.97,.96],[1,1]]);
     assert.equal(rec.duration,230);assert(Math.abs(rec.from-.97)<.012,JSON.stringify(rec));
    }
    assert(result.excluded&&result.lost&&result.multi&&result.back,JSON.stringify(result));
    await page.evaluate(()=>{window.contactClicks=0;document.querySelector("#ordinary").addEventListener("click",()=>{window.contactClicks++;});});
    assert.equal(await page.evaluate(()=>{const el=document.querySelector("#ordinary"),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));}),true,"real touch target is unobstructed in the mobile viewport");
    await page.locator("#ordinary").tap();
    assert.equal(await page.evaluate(()=>window.contactClicks),1,"real touch activation is not gated by press motion");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>!document.querySelector("#ordinary").getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback"));
    await page.locator("#ordinary").tap();
    assert.equal(await page.evaluate(()=>window.contactClicks),2,"reduced motion preserves action");
    assert.equal(await page.evaluate(()=>document.querySelector("#ordinary").getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),false);
    console.log(engine+" "+width+"px: quiet whole-control contact, cancellation, activation and reduced motion PASS (virtual device; not physical FPS)");
   }finally{await context.close();}
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
