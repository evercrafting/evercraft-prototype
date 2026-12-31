const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(path.join(process.cwd(),"tests/support/local-home-screen.cjs"));
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await (web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[web?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
    await useLocalLibrary(context,"Hold Flicker QA");
    await context.route(url=>url.origin!==new URL(server.base).origin,async r=>{
      const u=new URL(r.request().url());
      if(u.hostname==="cards.scryfall.io"||u.pathname.endsWith(".jpg")||u.pathname.endsWith(".webp")){
        return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#1e293b"/></svg>'});
      }
      return r.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(30000);

    // 1. Deck Editor grid: long-press + release opens viewer exactly once with zero side-slot oscillation
    await page.goto(server.base+"#/deck/gandalf/list",{waitUntil:"domcontentloaded"});
    const tile=page.locator("#decklist-results .gc > .open").nth(1);
    await tile.waitFor();
    await tile.scrollIntoViewIfNeeded();
    await page.evaluate(()=>{
      window.__holdSamples=[];
      let openCount=0;
      const mo=new MutationObserver(muts=>{
        for(const m of muts){
          for(const n of m.addedNodes){
            if(n instanceof Element&&n.matches(".viewer"))openCount++;
          }
        }
        window.__holdOpenCount=openCount;
      });
      mo.observe(document.body,{childList:true,subtree:true});
      window.__holdOpenCount=0;
    });

    const box=await tile.boundingBox();
    const cx=box.x+box.width/2,cy=box.y+box.height/2;
    await page.evaluate(([x,y])=>{
      function fireTouch(el,type,id,x,y,active){
        const pt={identifier:id,target:el,clientX:x,clientY:y,pageX:x,pageY:y};
        const ev=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperty(ev,"touches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"targetTouches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"changedTouches",{value:[pt]});
        el.dispatchEvent(ev);
      }
      const el=document.elementFromPoint(x,y);
      fireTouch(el,"touchstart",1,x,y,true);
      el.dispatchEvent(new PointerEvent("pointerdown",{pointerType:"touch",pointerId:1,isPrimary:true,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    },[cx,cy]);
    await page.waitForTimeout(550);
    await page.evaluate(([x,y])=>{
      const start=performance.now();
      const sample=()=>{
        const v=document.querySelector(".viewer");
        const sides=[...document.querySelectorAll(".viewer .slot.side .slide")].map(s=>{
          const cs=getComputedStyle(s);
          return cs.visibility==="visible"&&parseFloat(cs.opacity)>0.05;
        });
        window.__holdSamples.push({
          t:Math.round(performance.now()-start),
          mounted:!!v,
          pulling:!!v?.classList.contains("is-card-pulling"),
          sidesReady:sides.filter(Boolean).length,
        });
        if(performance.now()-start<950)requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      function fireTouch(el,type,id,x,y,active){
        const pt={identifier:id,target:el,clientX:x,clientY:y,pageX:x,pageY:y};
        const ev=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperty(ev,"touches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"targetTouches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"changedTouches",{value:[pt]});
        el.dispatchEvent(ev);
      }
      const el=document.elementFromPoint(x,y);
      fireTouch(el,"touchend",1,x,y,false);
      el.dispatchEvent(new PointerEvent("pointerup",{pointerType:"touch",pointerId:1,isPrimary:true,clientX:x,clientY:y,bubbles:true,cancelable:true}));
      el.click();
    },[cx,cy]);
    await page.locator(".viewer").waitFor();
    await page.waitForTimeout(1050);

    const openStats=await page.evaluate(()=>({
      openCount:window.__holdOpenCount,
      samples:window.__holdSamples,
    }));
    assert.equal(openStats.openCount,1,"Viewer must open exactly once on touch hold + release");
    let sideTransitions=0;
    for(let i=1;i<openStats.samples.length;i++){
      const prev=openStats.samples[i-1].sidesReady>0,curr=openStats.samples[i].sidesReady>0;
      if(prev!==curr)sideTransitions++;
      assert.equal(openStats.samples[i].pulling,false,"Preview/pull state must not reappear on open");
    }
    assert(sideTransitions<=1,"Side slots must transition hidden->shown at most once (got "+sideTransitions+")");

    // 2. Pull-down hold + release inside viewer: zero side-slot oscillation and pull state never reappears
    await page.evaluate(()=>{
      window.__pullSamples=[];
      const slot=document.querySelector(".viewer .slot:not(.side)");
      const r=slot.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      function fireTouch(el,type,id,x,y,active){
        const pt={identifier:id,target:el,clientX:x,clientY:y,pageX:x,pageY:y};
        const ev=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperty(ev,"touches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"targetTouches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"changedTouches",{value:[pt]});
        el.dispatchEvent(ev);
      }
      fireTouch(slot,"touchstart",2,x,y,true);
      fireTouch(slot,"touchmove",2,x,y+36,true);
      fireTouch(slot,"touchmove",2,x,y+70,true);
    });
    await page.waitForTimeout(250);
    await page.evaluate(()=>{
      const slot=document.querySelector(".viewer .slot:not(.side)");
      const r=slot.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2+70;
      const start=performance.now();
      const sample=()=>{
        const v=document.querySelector(".viewer");
        const sides=[...document.querySelectorAll(".viewer .slot.side .slide")].map(s=>{
          const cs=getComputedStyle(s);
          return cs.visibility==="visible"&&parseFloat(cs.opacity)>0.05;
        });
        window.__pullSamples.push({
          t:Math.round(performance.now()-start),
          mounted:!!v,
          pulling:!!v?.classList.contains("is-card-pulling"),
          sidesReady:sides.filter(Boolean).length,
        });
        if(performance.now()-start<950)requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      function fireTouch(el,type,id,x,y,active){
        const pt={identifier:id,target:el,clientX:x,clientY:y,pageX:x,pageY:y};
        const ev=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperty(ev,"touches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"targetTouches",{value:active?[pt]:[]});
        Object.defineProperty(ev,"changedTouches",{value:[pt]});
        el.dispatchEvent(ev);
      }
      fireTouch(slot,"touchend",2,x,y,false);
    });
    await page.waitForTimeout(1050);

    const pullStats=await page.evaluate(()=>window.__pullSamples);
    let pullReappeared=false,sawSettled=false,pullSideToggles=0;
    for(let i=0;i<pullStats.length;i++){
      if(!pullStats[i].pulling)sawSettled=true;
      else if(sawSettled)pullReappeared=true;
      if(i>0){
        const prev=pullStats[i-1].sidesReady>0,curr=pullStats[i].sidesReady>0;
        if(prev!==curr)pullSideToggles++;
      }
    }
    assert.equal(pullReappeared,false,"Pull preview state must never reappear after release");
    assert(pullSideToggles<=1,"Side slots must not oscillate on pull release (toggles="+pullSideToggles+")");

    assert.deepEqual(errors,[]);
    console.log(`${web?"WebKit":"Chromium"} hold/pull-release flicker regression PASS (openCount=1, sideTransitions=${sideTransitions}, pullSideToggles=${pullSideToggles})`);
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
