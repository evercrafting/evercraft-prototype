const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const ios=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const longId="long-name-fixture",smithy="thousand-moons-smithy-barracks-of-the-thousand";
const longName="The Unreasonably Long-Named Storyteller, Keeper of a Thousand Stormbound Libraries and Witness to the Last Dawn";
const legalType="Legendary Artifact Creature — Wizard Artificer and Chronicler of Many Events";
const registry={[longId]:{s:longId,n:longName,tl:legalType,mc:"{2}{W}{W}{W}{W}{W}{W}{W}{W}",ci:["W"],legal:"legal",
  mv:9,fin:["nonfoil"],set:"QA",cn:"1",artist:"The Artist with a Very Long Name for Checking Card Panel Attribution",uri:"https://scryfall.com"}};
const deck={id:"gandalf",name:"Viewer QA",kind:"custom",cmd:["gandalf-the-white"],cards:{
  "gandalf-the-white":1,"sol-ring":2,"arcane-signet":1,"plains":94,[longId]:1,[smithy]:1},pr:{},runs:[],notes:[]};
const cases=ios?[{width:320,height:600},{width:390,height:844,text:24}]:
  [{width:320,height:570},{width:412,height:860},{width:1024,height:768,text:24}];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(ios?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,
   args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const {width,height,text} of cases){
   const ctx=await browser.newContext({...devices[ios?"iPhone 13":"Pixel 7"],viewport:{width,height},deviceScaleFactor:1,
    serviceWorkers:"block",reducedMotion:text?"reduce":"no-preference"});
   try{
    await useLocalLibrary(ctx,"Card facts QA",{decks:{gandalf:deck},cardDB:registry});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(12000);
    const errs=[];p.on("pageerror",e=>errs.push(e.message));
    await p.goto(host.base+"#/list/gandalf");
    if(text)await p.addStyleTag({content:'html{font-size:'+text+'px!important}'});
    await p.locator("#g-sol-ring button.open").evaluate(el=>el.click());
    const viewer=p.getByRole("dialog",{name:"Card viewer"});
    const panel=viewer.locator(".v-info.card-detail-panel");
    const title=panel.locator("#vname");
    await title.waitFor();
    assert.equal(await title.textContent(),"Sol Ring");
    const measure=()=>panel.evaluate(el=>{
      const top=el.getBoundingClientRect().top+el.closest(".v-body").scrollTop;
      const fields=[".card-panel-identity",".card-panel-market",".card-panel-printing",".card-panel-actions",
        ".card-panel-attribution",".card-panel-extras","#vname",".card-panel-mana",".v-leg"];
      const geometry=fields.map(f=>{const r=el.querySelector(f).getBoundingClientRect();return [
        Math.round(r.top-el.getBoundingClientRect().top),Math.round(r.width),Math.round(r.height)
      ];});
      const panel=el.getBoundingClientRect(),art=document.querySelector(".viewer #car").getBoundingClientRect();
      const shell=[top,panel.left,panel.width,panel.height,art.width,art.height].map(Math.round);
      const face=document.querySelector(".card-viewer-face-slot")?.getBoundingClientRect();
      return {shell,geometry,face:face?[Math.round(face.width),Math.round(face.height)]:null,radius:getComputedStyle(el).borderRadius};
    });
    const initial=await measure();
    const next=viewer.getByRole("button",{name:"Next card",exact:true});
    const names=new Set(["Sol Ring"]);
    const steps=16;
    let visitedDFC=false;
    for(let i=0;i<steps;i++){
      await next.evaluate(el=>el.click());
      const n=await title.textContent();names.add(n);
      assert.deepEqual(await measure(),initial,"stable fact and artwork geometry on "+n);
      const isDFC=n.includes("Thousand Moons");
      assert.equal(await viewer.locator(".v-face").isVisible(),isDFC,"flip only appears for physical DFCs");
      visitedDFC ||= isDFC;
      if(n===longName){
        assert(await title.evaluate(el=>el.scrollHeight>el.clientHeight),"fixture actually overflows the two-line slot");
        await viewer.getByRole("button",{name:"Read full card name"}).click();
        const sheet=p.getByRole("dialog",{name:"Card information",exact:true});
        await sheet.getByText(longName,{exact:true}).waitFor();
        await sheet.getByText(legalType,{exact:false}).waitFor();
        await sheet.getByRole("button",{name:"Close card information",exact:true}).click();
        await sheet.waitFor({state:"detached"});
        assert.deepEqual(await measure(),initial);
      }
    }
    assert(names.has(longName)&&visitedDFC&&names.size>=5);
    const stacked=await next.evaluate(button=>{
      button.click();
      button.click();
      return document.querySelector(".card-panel-identity").getAnimations().length;
    });
    assert.equal(stacked,0,"a swipe burst must leave the shared carousel as the only motion owner");
    const trace=await next.evaluate(button=>new Promise(resolve=>{
      const gaps=[];let last=performance.now(),i=0;
      const step=t=>{
        gaps.push(t-last);last=t;button.click();
        if(++i<18)requestAnimationFrame(step);
        else resolve(gaps.slice(1).sort((a,b)=>a-b));
      };
      requestAnimationFrame(step);
    }));
    assert.deepEqual(await measure(),initial);
    assert.equal(await title.evaluate(el=>getComputedStyle(el).filter),"none");
    assert.equal(await viewer.locator(".card-panel-name").count(),1,"a single active information heading");
    if(process.env.EVERCRAFT_PANEL_SHOTS)await panel.screenshot({path:process.env.EVERCRAFT_PANEL_SHOTS+"-"+(ios?"ios":"chr")+"-"+width+".png"});
    console.log((ios?"WebKit iPhone":"Chromium")+" "+width+"px"+(text?" enlarged text":"")+
     ": "+names.size+" cards, identical panel/art/control geometry, long name access, DFC and rapid browse; virtual rAF p50 "+
     trace[Math.floor(trace.length*.5)].toFixed(1)+" ms / p95 "+trace[Math.floor(trace.length*.95)].toFixed(1)+" ms.");
    assert.deepEqual(errs,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
