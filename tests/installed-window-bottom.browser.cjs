const assert=require("node:assert/strict"),fs=require("node:fs/promises"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [device,width,height,inset,installed] of [["iPhone SE",375,667,0,true],["iPhone 13",390,844,34,true],["iPhone 13 landscape",844,390,21,true],["Pixel 7",412,840,0,false]]){
   const c=await browser.newContext({...devices[device],viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(c,"Installed viewport fixture");
    if(installed)await c.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await c.route(u=>u.origin!==new URL(host.base).origin,route=>route.abort());
    const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(22000);
    await p.goto(host.base+"#/home");
    await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
    const bounds=()=>p.evaluate(()=>{
      const v=visualViewport,d=document.querySelector("#dock"),cap=d.querySelector(".cap-in"),app=document.querySelector("#app"),main=app.querySelector(":scope > main.screen");
      const b=x=>Math.round(x.getBoundingClientRect().bottom),root=document.documentElement;
      const taps=[...cap.querySelectorAll("button,a")].map(e=>{
        const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      return {v:Math.round(v.offsetTop+v.height),doc:root.clientHeight,app:b(app),main:b(main),dock:b(d),cap:b(cap),
        height:root.style.getPropertyValue("--ec-installed-viewport-height"),shift:d.style.getPropertyValue("--ec-ios-dock-shift"),
        safe:Math.round(parseFloat(getComputedStyle(d).paddingBottom)),taps,ww:root.scrollWidth<=innerWidth};
    });
    const valid=async()=>{
      const g=await bounds(),m=JSON.stringify(g);
      for(const k of ["app","main","dock"])assert(Math.abs(g.v-g[k])<=1,k+" "+m);
      assert(Math.abs(g.dock-g.cap-g.safe)<=1,m);
      assert(g.ww&&g.taps.length>=4&&g.taps.every(Boolean),m);
      return g;
    };
    const assertContentPaint=async({negative=false}={})=>{
      // Use the actual Home scroll container, not CSS height assertions or the dock.
      // Give a normal-flow child two deterministic paint bands for pixel sampling.
      // This deliberately uses screenshot pixels, not hit testing: a non-interactive
      // opaque layer can leave pointer hit testing and every geometry check green.
      const points=await p.evaluate(()=>{
        const pane=document.querySelector("#app > main.screen"),cap=document.querySelector("#dock .cap-in");
        const oldScroll=pane.scrollTop,probe=document.createElement("div");
        probe.dataset.qaScrollPaint="true";probe.setAttribute("aria-hidden","true");
        probe.style.cssText="height:200vh;min-height:200vh;width:100%;background:repeating-linear-gradient(to bottom,#ec216c 0 16px,#29c985 16px 32px);pointer-events:none";
        pane.prepend(probe);
        const docWidth=document.documentElement.clientWidth,edge=innerHeight-5,dockBottom=cap.getBoundingClientRect().bottom;
        const sample=()=>[Math.floor(docWidth/2),edge];
        pane.scrollTop+=((edge-probe.getBoundingClientRect().top-8)%32+32)%32;
        window.qaRestoreScrollPaint=()=>{probe.remove();pane.scrollTop=oldScroll;};
        return {xy:sample(),dockBottom};
      });
      assert(points.xy[1]>points.dockBottom,"probe samples the rendered page below the floating dock");
      const paint=async()=>{
        const image=await p.screenshot({scale:"css",animations:"disabled"});
        return p.evaluate(async({png,xy})=>{
          const bytes=Uint8Array.from(atob(png),ch=>ch.charCodeAt(0));
          const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
          const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
          const ctx=canvas.getContext("2d");ctx.drawImage(bitmap,...xy,1,1,0,0,1,1);bitmap.close();
          return Array.from(ctx.getImageData(0,0,1,1).data);
        },{png:image.toString("base64"),xy:points.xy});
      };
      let mask;
      try{
        if(negative)
          mask=await p.addStyleTag({content:'body::after{content:"";position:fixed;inset:auto 0 0;height:8px;background:#101214;pointer-events:none;z-index:2000}'});
        const first=await paint();
        await p.evaluate(()=>{document.querySelector("#app > main.screen").scrollTop+=16;});
        const next=await paint();
        assert.notDeepEqual(first,next,"below-dock pixels must change as page content scrolls");
        const band=([r,g,b])=>r>g*2&&r>85?"red":g>r*2&&g>85?"green":"not painted";
        assert.deepEqual([band(first),band(next)].sort(),["green","red"],
          "both painted bands must reach the bottom of the renderable page, including through dock shadows");
      }finally{
        if(mask)await mask.evaluate(el=>el.remove());
        await p.evaluate(()=>window.qaRestoreScrollPaint());
      }
    };
    if(installed){
      await p.addStyleTag({content:`
        :root.ios-home-screen {--sab:${inset}px;--installed-height:var(--ec-installed-viewport-height,calc(100dvh - 54px)) !important;}
        :root.ios-home-screen #dock {bottom:calc(48px - var(--ec-ios-dock-shift,0px)) !important;}
      `});
      const before=await p.evaluate(()=>{
        const root=document.documentElement,dock=document.querySelector("#dock");
        root.style.removeProperty("--ec-installed-viewport-height");dock.style.removeProperty("--ec-ios-dock-shift");
        const v=visualViewport.offsetTop+visualViewport.height;
        const main=document.querySelector("#app > main.screen"),pane=document.querySelector("#app");
        return {strip:Math.round(v-main.getBoundingClientRect().bottom),app:Math.round(v-pane.getBoundingClientRect().bottom),dock:Math.round(v-dock.getBoundingClientRect().bottom)};
      });
      assert.deepEqual(before,{strip:54,app:54,dock:48},"fixture recreates the clipped app and separate floating dock");
      const dispatch=()=>p.evaluate(()=>visualViewport.dispatchEvent(new Event("resize")));
      await dispatch();
      const awaitFit=()=>p.waitForFunction(()=>document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift")==="48px"&&!!document.documentElement.style.getPropertyValue("--ec-installed-viewport-height"));
      await awaitFit();await valid();
      await assertContentPaint();
      // Negative control: bars remain tappable and geometry stays correct, but paint must fail.
      await assert.rejects(assertContentPaint({negative:true}),/below-dock pixels must change/);
      for(const [url,selector] of [["#/decks","main.decks-screen"],["#/tools","main"],["#/cards","#cq"],["#/list/gisa","#listmain"],["#/home","#home-title"]]){
        await p.evaluate(url=>location.hash=url,url);
        await p.locator(selector).first().waitFor();
        await dispatch();await awaitFit();await valid();
      }
      await p.evaluate(()=>{
        Object.defineProperty(visualViewport,"scale",{configurable:true,value:4});
        Object.defineProperty(visualViewport,"height",{configurable:true,value:Math.round(innerHeight/4)});
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await p.waitForFunction(()=>!document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift"));
      assert.equal((await bounds()).height,height+"px","pinch must not remeasure the layout");
      await p.evaluate(()=>{delete visualViewport.scale;delete visualViewport.height;visualViewport.dispatchEvent(new Event("resize"))});
      await awaitFit();
      await p.evaluate(()=>location.hash="#/cards");const input=p.locator("#cq");await input.focus();
      await p.evaluate(()=>{
        Object.defineProperty(visualViewport,"height",{configurable:true,value:innerHeight-145});
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await p.waitForFunction(()=>!document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift"));
      assert.equal((await bounds()).height,height+"px","keyboard must not shrink the installed layout");
      await input.blur();
      await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event("resize"))});
      await awaitFit();await valid();
    }else{
      await valid();
      assert.equal((await bounds()).height,"");
      assert.equal((await bounds()).shift,"");
    }
    if(process.env.EC_WINDOW_BOTTOM_SHOTS){
       const dir=process.env.EC_WINDOW_BOTTOM_SHOTS;await fs.mkdir(dir,{recursive:true});
       await p.screenshot({path:path.join(dir,(wk?"webkit":"chromium")+"-"+width+"-"+height+".png")});
    }
    assert.deepEqual(errors,[]);
    console.log(wk?"webkit":"chromium",device,installed?"installed model":"browser","full scroll viewport, dock and safe area, tab hit testing and keyboard/pinch isolation PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
