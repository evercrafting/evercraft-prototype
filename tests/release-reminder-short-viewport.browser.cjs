const assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.env.EC_ROOT||path.resolve(__dirname,'..');
const {serveHomeScreen,useLocalLibrary}=require(root+'/tests/support/local-home-screen.cjs');
const {localDenyProxy}=require(root+'/tests/support/profile-deny-proxy.cjs');
const id='secret_lair:doomsdrop';
(async()=>{
 const host=await serveHomeScreen(()=>root),deny=await localDenyProxy(host.base);
 try{
  for(const [name,engine,profile,bin] of [['Chromium',chromium,'Pixel 7',process.env.EVERCRAFT_QA_CHROMIUM],['WebKit',webkit,'iPhone 13',process.env.EC_WEBKIT]]){
   if(process.env.EC_CHROMIUM_ONLY&&engine!==chromium)continue;
   const b=await engine.launch({proxy:deny.proxy,executablePath:bin,
    ...engine===chromium&&{args:['--no-sandbox','--disable-background-networking','--disk-cache-size=8388608']}});
   try {
    for(const [width,height] of [[754,342],[667,270],[320,568],[1440,900]]){
     const compact=width>height&&width<=1024&&height<=500;
     const c=await b.newContext({...width<=1024?devices[profile]:{},viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
     try{
      await useLocalLibrary(c,'Release reminders viewport QA',{feed:{alerts:{[id]:true}}});
      // The compact tray test does not certify remote printing availability. Return
      // an explicit CORS-correct missing response for exact-print metadata rather
      // than racing a WebKit access-control rejection from an aborted fetch.
      await c.route(u=>u.origin!==new URL(host.base).origin,r=>{
       const url=new URL(r.request().url());
       if(url.origin==="https://api.scryfall.com"&&/^\/cards\/[a-z0-9]+\/[^/]+\/en$/.test(url.pathname)&&r.request().method()==="GET")
        return r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",code:"not_found",details:"Exact printing unavailable in isolated QA fixture"}});
       return r.abort();
      });
      const p=await c.newPage(),errors=[];p.setDefaultTimeout(11000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(host.base+'#/new',{waitUntil:'domcontentloaded'});
      const launch=p.getByLabel('Release reminders',{exact:true});
      const panel=p.locator('.magic-reminder-panel');
      const link=panel.getByRole('link',{name:/Doomsdrop/});
      const remove=panel.getByRole('button',{name:'Remove reminder for Doomsdrop',exact:true});
      const stored=()=>p.evaluate(k=>!!JSON.parse(localStorage.ec5).feed.alerts[k],id);
      const open=async()=>{
       await launch.click();await link.waitFor();
       if(compact)await panel.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      };
      const scrollToSaved=()=>link.evaluate(async row=>{
       const el=row.closest('.magic-reminder-panel');
       const distance=row.getBoundingClientRect().bottom-el.getBoundingClientRect().bottom+4;
       if(distance>0)el.scrollTop+=distance;
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      const measure=()=>panel.evaluate(el=>{
       const r=e=>e.getBoundingClientRect(),hit=e=>{const q=r(e);return e.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));};
       const panel=r(el),dock=r(document.querySelector('#dock .cap-in')),screen=el.closest('main');
       const open=el.querySelector('a[href*="secret_lair"]'),remove=el.querySelector('.magic-reminder-remove');
       return {top:panel.top,bottom:panel.bottom,height:panel.height,dock:dock.top,
        left:panel.left,right:panel.right,above:el.hasAttribute('data-magic-reminder-above'),
        compact:el.style.getPropertyValue('--magic-reminder-room'),
        outer:screen.scrollTop,room:[el.scrollTop,el.scrollHeight-el.clientHeight],
        link:hit(open),remove:hit(remove),size:r(remove).height};
      });
      await open();assert(await stored());
      const initial=await measure();
      if(compact)await scrollToSaved();
      const at=await measure();
      console.log(name,width,height,JSON.stringify({initial,at}));
      if(compact){
       assert.equal(at.outer,initial.outer,'The list scroll must not move the feed to avoid the dock');
       assert(at.height>=44&&at.bottom<=at.dock-1,'Tray must fit above dock: '+JSON.stringify(at));
       assert(at.link&&at.remove,'Saved link and Remove must have real hit targets within the tray');
      } else assert(!at.compact&&!at.above,'Portrait and desktop keep their ordinary placement');
      assert(at.size>=44);
      await link.click();await p.waitForFunction(k=>new URLSearchParams(location.hash.split('?')[1]).get('release')===k,id);
      assert(await stored(),'Opening a saved reminder does not remove it');
      await p.goto(host.base+'#/new',{waitUntil:'domcontentloaded'});
      // A hash-only navigation may retain the previous DOM until its next frame.
      // Reload the normal route explicitly and verify persisted fixture state before opening.
      await p.reload({waitUntil:'domcontentloaded'});
      await launch.waitFor();
      assert.equal(await launch.evaluate(el=>el.closest('details').open),false);
      assert(await stored());
      await open();if(compact)await scrollToSaved();
      await remove.click();await p.waitForFunction(k=>!JSON.parse(localStorage.ec5).feed.alerts[k],id);
      await panel.getByText(/No upcoming reminders saved/).waitFor();
      assert.equal(await stored(),false);assert.deepEqual(errors,[]);
     }finally{await c.close();}
    }
   }finally{await b.close();}
  }
 }finally{await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
