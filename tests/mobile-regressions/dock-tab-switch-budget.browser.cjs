const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

// #901: primary dock switches used to force style and layout by reading geometry
// while the incoming screen was still unpainted. Those reads are now skipped,
// cached, or moved to the resize delivery. This check spies on the removed reads
// from pointerdown through the microtasks and animation-frame callbacks that run
// before the next frame, and it checks that the dock highlight matches the tab.
const forbidden=[
  "primaryRendition",
  "queuePrimaryBannerWarmup",
  "paintCommanderFrame",
  "headerIsScrolled",
  "restoreRouteOffset",
  "primaryLaunchCovered",
  "checkAppOnReturn",
  "bindProgressiveBrowse",
  "elementsFromPoint",
  "syncAll",
];

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const host=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
    await useLocalLibrary(context,"Dock QA",{decks:{dockqa:{id:"dockqa",name:"Dock QA deck",kind:"built",status:"draft",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:12},pr:{},runs:[],visibility:"private"}}});
    await context.addInitScript(()=>{
      window.__dockReads=[];
      window.__dockSpy=false;
      const note=(kind,el)=>{
        if(!window.__dockSpy)return;
        const stack=String((new Error()).stack||"");
        const label=el&&el.nodeType===1?((el.id?"#"+el.id:"")+(typeof el.className==="string"?"."+el.className.trim().split(/\s+/).slice(0,2).join("."):"")):"";
        window.__dockReads.push({kind,label,stack});
      };
      const rect=Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect=function(){note("rect",this);return rect.call(this);};
      const rects=Element.prototype.getClientRects;
      Element.prototype.getClientRects=function(){note("clientRects",this);return rects.call(this);};
      const computed=window.getComputedStyle;
      window.getComputedStyle=function(el,pseudo){note("computed",el);return computed.call(this,el,pseudo);};
      for(const prop of ["offsetTop","offsetLeft","offsetWidth","offsetHeight","scrollLeft","clientWidth","clientHeight"]){
        const desc=Object.getOwnPropertyDescriptor(HTMLElement.prototype,prop)||Object.getOwnPropertyDescriptor(Element.prototype,prop);
        if(desc&&desc.get)Object.defineProperty(HTMLElement.prototype,prop,{configurable:true,get(){note(prop,this);return desc.get.call(this);}});
      }
      const scroll=Object.getOwnPropertyDescriptor(Element.prototype,"scrollTop");
      Object.defineProperty(Element.prototype,"scrollTop",{
        configurable:true,
        get(){note("scrollTop",this);return scroll.get.call(this);},
        set(value){note("setScrollTop",this);return scroll.set.call(this,value);},
      });
      const width=Object.getOwnPropertyDescriptor(window,"innerWidth");
      if(width&&width.get)Object.defineProperty(window,"innerWidth",{configurable:true,get(){note("innerWidth",null);return width.get.call(this);}});
      const points=document.elementsFromPoint;
      document.elementsFromPoint=function(){note("elementsFromPoint",null);return points.apply(this,arguments);};
      addEventListener("pointerdown",()=>{window.__dockReads=[];window.__dockSpy=true;},true);
      const dispatch=window.dispatchEvent;
      window.dispatchEvent=function(event){
        if(event&&event.type==="hashchange"){
          const result=dispatch.call(this,event);
          requestAnimationFrame(()=>{window.__dockSpy=false;window.__dockSwitchReads=window.__dockReads.slice();});
          return result;
        }
        return dispatch.call(this,event);
      };
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(host.base+"#/home");
    await page.locator("#dock .cap.tabs:not([hidden]) .ec-dock-indicator").waitFor({state:"attached",timeout:30000});
    await page.waitForTimeout(4000);
    const sequence=["#/decks","#/cards","#/tools","#/home","#/decks","#/home","#/cards","#/decks","#/tools","#/cards","#/home","#/tools","#/home","#/cards","#/home"];
    for(const href of sequence){
      const from=await page.evaluate(()=>location.hash);
      await page.evaluate(()=>{window.__dockSwitchReads=null;});
      await page.locator('#dock .cap.tabs a[href="'+href+'"]').tap();
      await page.waitForFunction(expected=>location.hash===expected,href);
      await page.waitForFunction(()=>Array.isArray(window.__dockSwitchReads));
      await page.waitForTimeout(250);
      const reads=await page.evaluate(()=>window.__dockSwitchReads||[]);
      const bad=reads.filter(read=>{
        if(forbidden.some(name=>read.stack.includes(name)))return true;
        if(read.label.startsWith("#capin")&&/\b(geometry|sync|cachedGeometry)\b/.test(read.stack))return true;
        return false;
      }).map(read=>read.kind+" "+read.label+" "+read.stack.split("\n").slice(1,5).join(" | "));
      assert.deepEqual(bad,[],from+"->"+href+" still forces a removed geometry read during the dock switch");
      const highlight=await page.evaluate(()=>{
        const rail=document.querySelector("#dock .cap.tabs:not([hidden]) > .cap-in");
        const active=rail&&rail.querySelector(":scope > .on");
        const pill=rail&&rail.querySelector(":scope > .ec-dock-indicator");
        if(!rail||!active||!pill)return null;
        const ar=active.getBoundingClientRect(),pr=pill.getBoundingClientRect();
        return {href:active.getAttribute("href"),dx:Math.abs(pr.left-ar.left),dy:Math.abs(pr.top-ar.top),dw:Math.abs(pr.width-ar.width),ready:pill.dataset.ready||""};
      });
      assert.equal(highlight&&highlight.href,href,from+"->"+href+" dock highlight follows the selected tab");
      assert.equal(highlight.ready,"1",from+"->"+href+" dock highlight is placed");
      assert.ok(highlight.dx<=1.5&&highlight.dy<=1.5&&highlight.dw<=1.5,from+"->"+href+" dock highlight matches the selected tab "+JSON.stringify(highlight));
    }
    assert.deepEqual(errors,[]);
    console.log((wk?"webkit-iphone13":"chromium-pixel7")+" dock switch geometry reads stayed deferred and highlights matched");
  }finally{
    if(browser)await browser.close();
    await host.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
