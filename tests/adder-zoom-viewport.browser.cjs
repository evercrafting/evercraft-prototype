const assert=require('node:assert/strict'),path=require('node:path');
const root=process.env.EC_ROOT||path.resolve(__dirname,'..');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require(root+'/tests/support/local-home-screen.cjs');
const {localDenyProxy}=require(root+'/tests/support/profile-deny-proxy.cjs');
(async()=>{
 const deny=await localDenyProxy(), host=await serveHomeScreen(()=>root);
 try{
  for(const [name,engine,profile,exe] of [['Chromium',chromium,'Pixel 7',process.env.EVERCRAFT_QA_CHROMIUM],['WebKit',webkit,'iPhone 13',process.env.EC_WEBKIT]]){
   if(process.env.EC_REAL_ONLY&&engine!==chromium)continue;
   const b=await engine.launch({proxy:{...deny.proxy,bypass:'127.0.0.1,localhost'},executablePath:exe,...engine===chromium&&{args:['--no-sandbox','--disable-background-networking','--disk-cache-size=8388608']}});
   try{
    for(const viewport of [{width:754,height:342},{width:390,height:664}]){
     const c=await b.newContext({...devices[profile],viewport,reducedMotion:'reduce',serviceWorkers:'block'});
     try{
      await useLocalLibrary(c,'Add cards viewport QA');
      await c.addInitScript(()=>{
       const vv=window.visualViewport, bridge=new EventTarget();let mocked;
       for(const k of ['height','width','offsetTop','offsetLeft','scale'])Object.defineProperty(bridge,k,{get:()=>mocked?.[k]??vv[k]});
       for(const event of ['resize','scroll'])vv.addEventListener(event,()=>bridge.dispatchEvent(new Event(event)));
       Object.defineProperty(window,'visualViewport',{configurable:true,value:bridge});
       window.__fixtureViewport=next=>{mocked=next;bridge.dispatchEvent(new Event('resize'));bridge.dispatchEvent(new Event('scroll'));};
      });
      const sol=require(root+'/tests/fixtures/viewer-printings.json').find(x=>x.name==='Sol Ring');
      await c.route('*'+'*/'+'*',r=>{
       const u=new URL(r.request().url());if(u.origin===new URL(host.base).origin)return r.continue();
       if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/search')return r.fulfill({json:{data:[sol]}});
       return r.abort();
      });
      const p=await c.newPage();p.setDefaultTimeout(10000);
      await p.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
      await p.getByRole('button',{name:'Add Cards',exact:true}).click();
      const dialog=p.getByRole('dialog',{name:'Add cards'}),input=dialog.getByRole('searchbox');
      await input.fill('Sol Ring');await dialog.locator('[data-addpick="sol-ring"]').waitFor();
      await input.blur(); // Keep real search/results, but no text focus or keyboard.
      const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const measure=()=>dialog.evaluate(el=>{
       const box=e=>e?.getBoundingClientRect().toJSON();
       const container=el.querySelector('.ad-res'),row=el.querySelector('[data-addpick="sol-ring"]');
       const p=box(el),r=box(container),s=box(row),back=box(el.querySelector('.ad-back'));
       const bHit=document.elementFromPoint(back.x+back.width/2,back.y+back.height/2)?.closest('.ad-back')!=null;
       return {scale:visualViewport.scale,offset:visualViewport.offsetTop,visualHeight:visualViewport.height,panel:p.height,
         panelTop:p.top,results:r.height,availableAboveFold:Math.max(0,p.bottom-Math.max(r.top,s.top)),hitBack:bHit,row:s.height,
         pin:el.style.getPropertyValue('--search-height')};
      });
      const initial=await measure();assert(initial.results>130&&initial.hitBack,JSON.stringify(initial));
      const deckBefore=await p.evaluate(()=>localStorage.ec5);
      assert(deckBefore,'fixture uses saved local test data');
      const cdp=engine===chromium?await c.newCDPSession(p):null;
      if(cdp){
       await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:4});
       await p.waitForFunction(()=>visualViewport.scale>3.8);
      }else await p.evaluate(()=>{
       window.__fixtureViewport({height:innerHeight/4,offsetTop:19,scale:4});
      });
      await frame();
      const zoom=await measure();
      console.log(name,viewport,JSON.stringify({initial,zoom}));
      if(!process.env.EC_OBSERVE){assert.equal(zoom.panel,initial.panel,'Zoom alone must not resize Add Cards');assert.equal(zoom.results,initial.results,'Zoom alone must preserve existing layout results');assert(zoom.availableAboveFold>=initial.availableAboveFold-.1,'Zoom must not clip overflow results inside the panel');}
      if(cdp){await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await p.waitForFunction(()=>visualViewport.scale===1);}
      await p.evaluate(()=>window.__fixtureViewport(null));await frame();
      const keyboard=await p.evaluate(async()=>{
       const h=innerHeight-140;
       document.querySelector('#aq').focus();window.__fixtureViewport({height:h,offsetTop:17,scale:1});
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return h;
      });
      const fitted=await measure();console.log(name,viewport,'synthetic keyboard',JSON.stringify(fitted));
      assert(Math.abs(fitted.panel-keyboard)<=1&&Math.abs(fitted.panelTop-17)<=1,'Scale=1 real keyboard shape must still size and anchor overlay');
      await p.evaluate(()=>{document.querySelector('#aq').blur();window.__fixtureViewport(null);});await frame();
      await dialog.getByRole('button',{name:'Back to decklist'}).click();
      await dialog.waitFor({state:'detached'});
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks),JSON.parse(deckBefore).decks,'query and close must not touch saved decks');
      if(viewport.width===390&&!process.env.EC_OBSERVE){
       await p.goto(host.base+'#/decks',{waitUntil:'domcontentloaded'});
       await p.getByRole('button',{name:'New Deck',exact:true}).click();
       await p.getByRole('button',{name:/Build from scratch/}).click();
       const scratch=p.getByRole('dialog',{name:'Build from scratch'}),search=scratch.getByRole('searchbox');
       await search.fill('Ghoulcaller');
       await scratch.getByRole('button',{name:/Ghoulcaller Gisa/}).waitFor();
       await search.blur();await frame();
       const geometry=()=>scratch.evaluate(el=>({panel:el.getBoundingClientRect().height,results:el.querySelector('#ndres').getBoundingClientRect().height}));
       const baseline=await geometry();assert(baseline.results>44);
       if(cdp){await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:4});await p.waitForFunction(()=>visualViewport.scale>3.8);}
       else await p.evaluate(()=>window.__fixtureViewport({height:innerHeight/4,offsetTop:19,scale:4}));
       await frame();
       assert.deepEqual(await geometry(),baseline,'Pinch must not clip scratch commander search results within the overlay');
       if(cdp)await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
       const h=await p.evaluate(()=>{
        const height=innerHeight-140;document.querySelector('.scratch-builder input[type=search]').focus();
        window.__fixtureViewport({height,offsetTop:17,scale:1});return height;
       });
       await frame();
       assert.equal((await geometry()).panel,h,'Scratch still fits the scale-one keyboard');
       await p.evaluate(()=>{document.activeElement.blur();window.__fixtureViewport(null);});await frame();
       await scratch.getByRole('button',{name:'Close',exact:true}).click();await scratch.waitFor({state:'detached'});
       assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks),JSON.parse(deckBefore).decks,'scratch search and Cancel must not touch saved decks');
       console.log(name,'scratch commander search retained at zoom and resized for keyboard (no creation)');
      }
     }finally{await c.close();}
    }
   }finally{await b.close();}
  }
 }finally{await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
