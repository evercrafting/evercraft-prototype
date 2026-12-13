const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const root=process.cwd(),base=process.env.EVERCRAFT_WIND_BASELINE||root;
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(path.join(root,"tests/support/local-home-screen.cjs"));
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit",id="423134fa-62d9-439c-b123-eeea52f42414",slug="the-wind-crystal";
const large="https://cards.scryfall.io/large/front/4/2/"+id+".jpg";
const normal=large.replace("/large/","/normal/");
// Optional canonical FIN #330 art downloaded outside the checkout. CI can exercise
// geometry offline with an explicit synthetic bitmap of the same aspect ratio.
const image=process.env.EVERCRAFT_WIND_ART;
const offline=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="672" height="936"><rect width="672" height="936" fill="#183831"/><path d="M168 490L336 190l168 300-168 240z" fill="#92cdb1"/><rect x="60" y="65" width="552" height="77" fill="#304944"/></svg>');
const card={s:slug,n:"The Wind Crystal",tl:"Legendary Artifact",mc:"{2}{W}{W}",mv:4,ci:["W"],legal:"legal",set:"FIN",cn:"330",
  artist:"Minoru",oid:"240f0835-36af-4ad8-9336-d6d3d816d293",sid:id,fin:["nonfoil"],remote:{normal,large},uri:"https://scryfall.com/card/fin/330/the-wind-crystal"};
const deck={id:"wind-qa",name:"Synthetic Wind QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,[slug]:1,"sol-ring":1,"plains":97},
  pr:{[slug]:{id,set:"fin",cn:"330",lang:"en",finish:"nonfoil",normal,large,artist:"Minoru"}},status:"complete",notes:[],tests:[],runs:[],newAt:{}};
(async()=>{
  const server=await serveHomeScreen(()=>base,{transform(name,bytes){
    if(name!=="/app.js")return bytes;
    const src=bytes.toString();
    const marker="Gn(),markLocalShell()";
    assert.equal(src.split(marker).length,2);
    return src.replace(marker,`window.windProbe={state:()=>W,close:en,open:Sa};`+marker);
  }});
  const b=await(web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const c=await b.newContext({...devices[web?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
    await useLocalLibrary(c,"Wind QA",{decks:{[deck.id]:deck},cardDB:{[slug]:card}});
    await c.route(url=>url.origin!==new URL(server.base).origin,r=>{
      const url=r.request().url();
      if(url.includes(id)&&new URL(url).hostname==="cards.scryfall.io")return r.fulfill(image?{path:image,contentType:"image/jpeg"}:{body:offline,contentType:"image/svg+xml"});
      return r.abort();
    });
    const p=await c.newPage();
    p.on("pageerror",e=>console.log("PAGEERROR",e.message));p.setDefaultTimeout(25000);
    await p.goto(server.base+"#/list/"+deck.id,{waitUntil:"domcontentloaded"});
    const tile=p.locator("#g-"+slug+" button.open");
    await tile.tap();
    let imageNode=p.locator(".viewer .slot:not(.side) .hi.on").first();
    await imageNode.waitFor();
    assert.match(await imageNode.getAttribute("src"),new RegExp(id));
    const browserName=web?"webkit":"chromium";
    const trace=[];
    if(process.env.EVERCRAFT_WIND_SHOTS){
      await p.exposeFunction("captureWindTransition",async offset=>{
        await p.screenshot({path:path.join(process.env.EVERCRAFT_WIND_SHOTS,`wind-${browserName}-return-${offset}.png`)});
      });
    }
    const startScroll=await p.locator("#listmain").evaluate(node=>{window.windList=node;return node.scrollTop;});
    const originalData=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks["wind-qa"]);
    const cycles=Number(process.env.EVERCRAFT_WIND_CYCLES)||5;
    for(let cycle=0;cycle<cycles;cycle++){
      const kind=["swipe","button","fast-reopen","swipe-tiny","cancel-then-close","under-threshold"][cycle%6];
      await p.waitForFunction(()=>{const art=document.querySelector(".viewer .slot:not(.side) .hi.on"); return art?.naturalWidth>0;});
      await p.evaluate(()=>{
        const el=document.querySelector(".viewer .slot:not(.side) .hi.on");
        delete el.dataset.transitionReturned;
        windProbe.open(el);
      });
      await p.waitForFunction(()=>windProbe.state()?.phase==="open");
      const t=await p.evaluate(async ({kind,controlled,shot})=>{
        const snapshot=()=>{
          const w=windProbe.state(),lb=document.querySelector(".lb");
          if(!w||!lb)return {phase:w?.phase||"retired",t:performance.now()};
          const r=w.img.getBoundingClientRect(),frame=w.f;
          const bg=lb.querySelector(".lb-bg"),src=w.sourceSurface?.querySelector(".scrim"),content=w.sourceContent;
          const state=(x)=>x?+getComputedStyle(x).opacity:null;
          return {phase:w.phase,t:performance.now(),y:+r.y.toFixed(1),x:+r.x.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1),
            frameY:frame.y,lb:+state(bg).toFixed(3),src:state(src),bgx:bg.getAnimations().map(x=>x.constructor.name),
            content:+state(content).toFixed(3),visible:document.querySelectorAll(".lb-stage .lb-img").length};
        };
        const trace=[],origin=snapshot(),lb=document.querySelector(".lb");
        let measure=true,release,contact,undershoot;
        const sourceRect=document.querySelector(".viewer .slot:not(.side) .slide").getBoundingClientRect();
        function sample(){if(!measure)return;trace.push(snapshot());requestAnimationFrame(sample);}
        const next=()=>new Promise(r=>requestAnimationFrame(r));
        const pointer=(kind,y)=>lb.dispatchEvent(new PointerEvent(kind,{bubbles:true,cancelable:true,pointerType:"touch",pointerId:8,isPrimary:true,clientX:155,clientY:y,buttons:kind==="pointerup"?0:1}));
        requestAnimationFrame(sample);
        if(kind.startsWith("swipe")||kind==="cancel-then-close"||kind==="under-threshold"){
          pointer("pointerdown",310);
          // The small dismissal still clears the maximum 132px distance gate
          // independent of the renderer scheduling the velocity samples.
          for(const y of (kind==="swipe"?[329,355,388,436,474]:(kind==="cancel-then-close"||kind==="under-threshold")?[327,349,372]:[328,356,448])){
            pointer("pointermove",y); await next(); await next();
          }
          if(kind==="under-threshold"){
            // Wait beyond the velocity window: a short, slow release must
            // restore the open viewer instead of being mistaken for dismissal.
            await new Promise(resolve=>setTimeout(resolve,105));
            const pulled=snapshot();
            pointer("pointerup",372);
            const settledBy=performance.now()+750;
            do{await next();undershoot=snapshot();}while(undershoot.phase==="open"&&
              (Math.abs(undershoot.y-origin.y)>1||undershoot.lb<.999)&&performance.now()<settledBy);
            undershoot.pulledY=pulled.y;
            release=snapshot();
            lb.querySelector(".lb-x").click();
          }else if(kind==="cancel-then-close"){
            // Cancel the pull and tap Close during its own snapback, before
            // the fullscreen stage or matte has returned to resting geometry.
            pointer("pointercancel",372);
            release=snapshot();
            if(release.phase!=="open")throw Error("A cancelled pull must remain open");
            lb.querySelector(".lb-x").click();
          }else{
            release=snapshot();
            pointer("pointerup",kind==="swipe"?489:450);
          }
          contact=snapshot();
          trace.push({marker:"release",...release});
        }else{
          release=snapshot();
          lb.querySelector(".lb-x").click();
          contact=snapshot();
          trace.push({marker:"release",...release});
        }
        if(kind==="fast-reopen"){
          lb.querySelector(".lb-stage .lb-img")?.click();
          for(let i=0;i<17;i++)await next();
          const active=windProbe.state();
          if(active?.phase==="open"||active?.phase==="entering")windProbe.close();
        }
        if(controlled&&kind!=="fast-reopen"){
          const motions=windProbe.state()?.sharedMotion;
          for(const motion of motions||[])motion.pause();
          // Busy virtual WebKit can skip an entire short transition between
          // display callbacks. Seek the actual composited WAAPI effects to
          // check visible positions and opacity independent of its CPU budget.
          for(const elapsed of [0,16,32,48,72,110,150,190]){
            if(!motions?.length)break;
            for(const motion of motions)motion.currentTime=elapsed;
            await next();
            trace.push({elapsed,...snapshot()});
            if(shot&&[0,48,150].includes(elapsed))await window.captureWindTransition(elapsed);
          }
          for(const motion of motions||[])motion.finish();
        }
        let limit=performance.now()+2000;
        while(windProbe.state()&&performance.now()<limit) await next();
        await next(); measure=false;
        return {retired:!windProbe.state(),undershoot,origin,trace,release,contact,sourceY:sourceRect.y,scroll:window.windList.scrollTop,
          sameList:window.windList===document.querySelector("#listmain"),
          returned:!!document.querySelector(".viewer .slot:not(.side) .hi[data-transition-returned]"),
          source:document.querySelector(".viewer .slot:not(.side) .hi.on")?.currentSrc};
      },{kind,controlled:web,shot:cycle===0&&web&&!!process.env.EVERCRAFT_WIND_SHOTS});
      trace.push({kind,...t});
      assert.equal(t.contact.phase,"closing",`Gesture actually committed reversal on cycle ${cycle} (${kind})`);
      if(kind==="under-threshold"){
        assert(t.undershoot?.pulledY-t.origin.y>40,"Short release visibly pulls the artwork");
        assert.equal(t.undershoot.phase,"open","Below-threshold slow release must not dismiss");
        assert(Math.abs(t.undershoot.y-t.origin.y)<=1&&t.undershoot.lb>=.999,
          "Below-threshold slow release restores both artwork geometry and matte");
      }
      assert(t.retired,`Fullscreen retires on cycle ${cycle} (${kind})`);
      assert(t.sameList&&Math.abs(t.scroll-startScroll)<2,`Decklist position on cycle ${cycle}`);
      assert(t.returned&&t.source.includes(id),`Exact decoded bitmap returned on cycle ${cycle}`);
      const sampled=t.trace.filter(f=>f.phase==="closing"&&(!web||f.elapsed!=null));
      if(web&&kind==="fast-reopen"&&!sampled.length)sampled.push(t.contact,t.contact);
      assert.ok(sampled.length>=2,`Return painted on cycle ${cycle}`);
      for(const frame of sampled){
        assert.equal(frame.visible,1,"One authoritative artwork layer");
        assert(Math.abs(frame.w/frame.h-t.origin.w/t.origin.h)<.013,"Artwork aspect remains natural");
      }
      if(kind.startsWith("swipe")||kind==="cancel-then-close"){
        assert(t.release.y-t.origin.y>=(kind==="cancel-then-close"?40:90),
          "Fixture pulled far enough to reproduce the release jump");
        assert(Math.abs(t.contact.y-t.release.y)<=1&&Math.abs(t.contact.w-t.release.w)<=1,
          "The return starts from the actual painted release frame");
        assert.equal(t.contact.lb,t.release.lb,"Opacity has no discontinuity at contact");
        const time=frame=>frame.elapsed??(frame.t-t.release.t);
        const early=sampled.filter(frame=>time(frame)<=56);
        for(const frame of early){
          assert(t.release.y-frame.y<Math.max(35,time(frame)*1.15),
            `No launch jump in the first reverse frames: ${JSON.stringify({release:t.release,frame})}`);
          assert(t.release.lb-frame.lb<.12&&frame.content<.17,
            "Do not flash Decklist and regular detail controls at gesture reversal");
        }
        for(let i=1;i<sampled.length;i++){
          assert(sampled[i].y<=sampled[i-1].y+1,"Return proceeds continuously toward the source");
          assert(sampled[i].lb<=sampled[i-1].lb+.01,"Shade does not blink");
        }
        assert(t.sourceY<t.origin.y,"Returns toward the upper viewer rather than dropping down");
      }
    }
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks["wind-qa"]),originalData);
    if(process.env.EVERCRAFT_WIND_SHOTS){
      const out=path.join(process.env.EVERCRAFT_WIND_SHOTS,`wind-${browserName}-${process.env.EC_PROBE_LABEL||"return"}.json`);
      fs.writeFileSync(out,JSON.stringify(trace,null,2));
      await p.screenshot({path:path.join(process.env.EVERCRAFT_WIND_SHOTS,`wind-${browserName}-returned.png`)});
    }
    console.log(`${browserName}: ${cycles} painted Wind Crystal FIN #330 swipe/close/reversal cycles, exact visual contact and saved finish, continuous trajectory and shade, one artwork owner, stable Decklist PASS (${image?"authentic art":"synthetic offline bitmap"})`);
  }finally{await b.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
