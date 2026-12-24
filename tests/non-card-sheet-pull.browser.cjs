/* Isolated real DOM / production CSS and controller probe, not a full route or phone scanout test.
 * Existing real-route notification, profile, settings and card regressions remain authoritative. */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const source=readFileSync("app.js","utf8");
const controller=source.slice(source.indexOf("function bindNonCardSheetPull("),source.indexOf("function oa(){"));
const css=readFileSync("styles.css","utf8");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const frameTimes=async page=>page.evaluate(()=>new Promise(resolve=>{
 const t=[];function f(ms){t.push(ms);if(t.length===41)resolve(t.slice(1).map((x,i)=>x-t[i]));else requestAnimationFrame(f)}requestAnimationFrame(f);
}));
(async()=>{
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   await context.route("**/*",r=>r.abort());
   const p=await context.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"><h1>Underlying fixture</h1><p>Unchanged background</p></main>');
   await p.addStyleTag({content:css});
   await p.evaluate(()=>document.documentElement.style.setProperty("--sat","48px"));
   await p.addScriptTag({content:controller+`
     window.dismissSheet=(s)=>{s.dataset.dismissing="true";window.lastRelease=s.style.transform;const b=s.previousElementSibling;s.remove();b.remove()};
     window.mount=(type)=>{const b=document.createElement("div");b.className="sheet-bg";b.dataset.shellOverlay="";
       const s=document.createElement("div");s.className="sheet "+(type==="full"?"notification-sheet":"profile-menu");s.dataset.shellOverlay="";s.dataset.nonCardMotion="true";
       if(type==="full")s.dataset.sheetMotion="notifications";
       s.innerHTML='<div class="sheet-chrome ec-sheet-chrome"><div class="ec-pull-row grab"></div><header class="pk-head"><h3>Fixture overlay</h3><button>Close</button></header></div><div class="sheet-scroll" tabindex="0"><p>Scroll content</p><input placeholder="Unchanged input"></div>';
       document.body.append(b,s);bindNonCardSheetPull(s,{chromeOnly:true});return s};
     window.send=(phase,y,x=0,target=".ec-pull-row")=>{const e=document.querySelector(target),s=e.closest(".sheet");
       const pt={identifier:1,clientX:150+x,clientY:100+y},evt=new Event("touch"+phase,{bubbles:true,cancelable:true});
       Object.defineProperties(evt,{touches:{value:/end|cancel/.test(phase)?[]:[pt]},changedTouches:{value:[pt]}});
       e.dispatchEvent(evt);return evt.defaultPrevented};
     window.position=()=>{const s=document.querySelector(".sheet");const t=getComputedStyle(s).transform;return t==="none"?0:new DOMMatrixReadOnly(t).m42};
   `});
   const blank=await frameTimes(p);
   for(const type of ["full","compact"]){
    await p.evaluate(t=>window.mount(t),type);
    await p.locator(".sheet").evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{}))));
    const readPaint=()=>p.locator(".sheet").evaluate(s=>{
      const c=s.querySelector(".ec-noncard-sheet-contour"),base=getComputedStyle(s,"::before"),cs=getComputedStyle(s),active=c&&getComputedStyle(c).display!=="none",m=active?getComputedStyle(c):base;
      const grip=s.querySelector(".ec-pull-row").getBoundingClientRect(),edge=active?Math.max(s.getBoundingClientRect().top,c.getBoundingClientRect().top):s.getBoundingClientRect().top;
      return {clip:cs.clipPath,material:m.backgroundColor,sheen:m.backgroundImage,baseVisibility:base.visibility,capActive:!!active,capHeight:active?c.getBoundingClientRect().height:0,gripGap:grip.top-edge,top:active?new DOMMatrixReadOnly(m.transform).m42:0,scrim:getComputedStyle(s.previousElementSibling).backdropFilter};
    });
    const rest=await readPaint();
    await p.evaluate(()=>{send("start",0);send("move",18)});
    assert.equal(await p.evaluate(()=>position()),18);
    const paint=await readPaint();
    assert.equal(paint.scrim,"none");assert.equal(paint.material,rest.material);assert.equal(paint.sheen,rest.sheen);
    if(type==="full"){
      assert.equal(paint.material,"rgba(16, 18, 20, 0.75)");assert.equal(paint.baseVisibility,"hidden");assert(paint.capActive);assert(paint.capHeight>=844);assert.equal(paint.clip,"none");assert(Math.abs(paint.top-(-24+72*18/110))<.1);
      for(const y of [55,110,140,22,18]){
        await p.evaluate(y=>new Promise(resolve=>{send("move",y);requestAnimationFrame(()=>requestAnimationFrame(resolve))}),y);
        const value=await readPaint(),offset=await p.evaluate(()=>position()),expected=-24+72*Math.min(offset/110,1);
        assert(Math.abs(value.top-expected)<.15,"fixed rounded edge tracks actual pull and reversal");
        assert(Math.abs(value.gripGap-(rest.gripGap-Math.max(0,expected)))<.2,"only redundant safe-area paint is removed");
        assert.equal(value.material,rest.material);assert.equal(value.sheen,rest.sheen);
      }
    }else{assert.equal(paint.material,rest.material);assert(Math.abs(paint.gripGap-rest.gripGap)<.2)}
    const timing=frameTimes(p);
    await p.evaluate(()=>new Promise(resolve=>{
      let i=0;
      function tick(){i++;send("move",18+Math.sin(i/8)*13);if(i<30)requestAnimationFrame(tick);else{send("move",28);send("cancel",28);resolve()}}
      requestAnimationFrame(tick);
    }));
    await p.waitForFunction(()=>Math.abs(position())<.5);
    const times=await timing;
    const summarize=a=>{const s=[...a].sort((x,y)=>x-y);return {median:s[Math.floor(s.length/2)],p95:s[Math.ceil(s.length*.95)-1],max:Math.max(...s),over25:s.filter(x=>x>25).length}};
    console.log(JSON.stringify({engine:wk?"webkit":"chromium",width,type,control:summarize(blank),drag:summarize(times)}));
    await p.waitForFunction(()=>!document.querySelector(".sheet").classList.contains("sheet-dragging"));
    const returned=await readPaint();assert.equal(returned.material,rest.material);assert.equal(returned.sheen,rest.sheen);assert(Math.abs(returned.gripGap-rest.gripGap)<.2);assert(!returned.capActive);
    await p.evaluate(()=>{send("start",0);send("move",110)});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    // Force an exact visible in-flight return sample; regrab from presentation.
    const before=await p.locator(".sheet").evaluate(s=>{send("cancel",110);getComputedStyle(s).transform;const a=s.getAnimations().find(x=>x.transitionProperty==="transform");assertNotMissing(a);a.pause();a.currentTime=60;return position();function assertNotMissing(v){if(!v)throw Error("Missing transform return transition")}});
    await p.evaluate(()=>{send("start",0);send("move",20)});
    assert((await p.evaluate(()=>position()))>before+15,"regrab must follow the sampled presentation");
    await p.evaluate(()=>{send("end",100)});
    await p.locator(".sheet").waitFor({state:"detached"});
    assert((await p.evaluate(()=>window.lastRelease)).includes("px"));
    assert.equal(await p.locator("#app h1").innerText(),"Underlying fixture");
   }
   assert.deepEqual(errors,[]);await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
