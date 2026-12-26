const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=path.resolve(__dirname,"../..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
const start=app.indexOf("const sharedTapControl=");
const end=app.indexOf('document.addEventListener("keydown",event=>{\n  if(event.key==="Tab")',start);
assert(start>=0&&end>start,"production shared contact controller");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const fixture=`<main id="app"><section class="home-page">
<a id="play" class="btn" href="#/play/qa">Playtest</a>
<a id="edit" class="btn ec-action" href="#/list/qa">Edit deck</a>
<div class="dtile" id="deck"><a class="dt-hit" href="#/deck/qa">Deck</a></div>
<a class="recent-deck" id="recent" href="#/deck/recent">Recent deck</a>
<a class="discovery-destination" id="discovery" href="#/commanders">Discovery</a>
<button id="ordinary" class="btn" type="button">In-place action</button>
</section><nav id="dock"><a id="tab" href="#/analysis/qa">Analysis</a></nav></main>`;
(async()=>{
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"no-preference",serviceWorkers:"block"});
   try{
    const page=await context.newPage();
    const origin="http://127.0.0.1:17891";
    await page.route("**/*",route=>route.request().url()===origin+"/"?route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+fixture+"</body></html>"}):route.abort());
    await page.goto(origin+"/");
    await page.addStyleTag({content:css});
    await page.addStyleTag({content:"#app{position:relative;display:block;width:100%;max-width:none;margin:0;overflow:visible} #app section{display:grid;gap:8px;position:relative} #app button,#app a,#deck{position:relative;display:block;width:180px;min-height:44px} #dock{position:relative!important;display:block!important;visibility:visible!important;opacity:1!important} .dt-hit{position:static!important;display:block}"});
    await page.addScriptTag({content:'document.addEventListener("pointerdown",e=>document.documentElement.dataset.ecInputPointer=e.pointerType,{capture:true,passive:true});\n'+app.slice(start,end)});
    const targets=[["#play","#play"],["#edit","#edit"],["#deck .dt-hit","#deck"],["#recent","#recent"],["#discovery","#discovery"]];
    for(const [target,visual] of targets){
     for(const release of ["pointerup","click-fallback"]){
      const result=await page.evaluate(async({target,visual,release})=>{
       const link=document.querySelector(target),face=document.querySelector(visual);
       const motion=()=>face.getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");
       const send=type=>link.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,isPrimary:true,pointerType:"touch",pointerId:19,button:0,clientX:50,clientY:50}));
       const base=face.getBoundingClientRect().width,alpha=Number(getComputedStyle(face).opacity);
       const resting=()=>!["running","paused","pending"].includes(motion()?.playState)&&Math.abs(face.getBoundingClientRect().width-base)<.2&&Math.abs(Number(getComputedStyle(face).opacity)-alpha)<.001;
       const from=location.href;
       send("pointerdown");const effect=motion();if(!effect)throw Error(target+" lost contact feedback");
       effect.pause();effect.currentTime=80;
       const compressed=face.getBoundingClientRect().width/base;
       let atActivation=false,clicks=0;
       link.addEventListener("click",()=>{atActivation=resting();clicks++;},{once:true});
       if(release==="pointerup")send("pointerup");
       const releaseFinished=release!=="pointerup"||effect.playState==="finished";
       const beforeClick=resting();
       link.click();
       const reached=location.hash===link.hash;
       await new Promise((resolve,reject)=>{const stop=()=>{clearTimeout(deadline);window.removeEventListener("popstate",onBack);};const onBack=()=>{if(location.href===from){stop();resolve();}};const deadline=setTimeout(()=>{stop();reject(Error("Back did not restore "+from));},2500);window.addEventListener("popstate",onBack);history.back();});
       return {compressed,beforeClick,releaseFinished,atActivation,clicks,reached,backResting:resting()&&!motion(),idle:effect.playState==="idle"};
      },{target,visual,release});
      assert(Math.abs(result.compressed-.97)<.012,JSON.stringify(result));
      if(release==="pointerup")assert(result.beforeClick&&result.releaseFinished,target+" still compressed or unfinished at pointer release");
      assert(result.atActivation,target+" still compressed before navigation handler ("+release+")");
      assert(result.clicks===1&&result.reached&&result.backResting&&result.idle,JSON.stringify(result));
     }
    }
    // In-place controls retain the approved easing; a dock link retains its
    // independent owner, and real touch/keyboard actions stay unblocked.
    const local=await page.evaluate(()=>{
     const button=document.querySelector("#ordinary");
     const send=type=>button.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerType:"touch",pointerId:20,button:0,clientX:50,clientY:50}));
     send("pointerdown");const animation=button.getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");animation.pause();animation.currentTime=80;
     send("pointerup");button.click();
     const stays=button.getAnimations().includes(animation);
     window.dispatchEvent(new Event("popstate"));
     return {stays,settled:animation.playState==="idle"};
    });
    assert(local.stays&&local.settled,JSON.stringify(local));
    await page.locator("#play").tap();
    await page.waitForURL("**/#/play/qa");
    await page.goBack();
    await page.locator("#tab").focus();await page.keyboard.press("Enter");
    await page.waitForURL("**/#/analysis/qa");
    await page.goBack();
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.locator("#edit").tap();
    await page.waitForURL("**/#/list/qa");
    assert.equal(await page.locator("#edit").evaluate(el=>el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),false);
    console.log(engine+" "+width+"px route press: pre-navigation rest, real history returns, local feedback, tap, keyboard, reduced motion PASS");
   }finally{await context.close();}
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
