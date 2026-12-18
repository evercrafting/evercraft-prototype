const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.env.EC_ROOT||path.resolve(__dirname,'..');
const {serveHomeScreen,useLocalLibrary}=require(root+'/tests/support/local-home-screen.cjs');
const {localDenyProxy}=require(root+'/tests/support/profile-deny-proxy.cjs');

(async()=>{
 const deny=await localDenyProxy(),host=await serveHomeScreen(()=>root);
 try{
  for(const [name,engine,executablePath] of [['Chromium',chromium,process.env.EVERCRAFT_QA_CHROMIUM],['WebKit',webkit,process.env.EC_WEBKIT]]){
   const browser=await engine.launch({proxy:{...deny.proxy,bypass:'127.0.0.1,localhost'},executablePath,...engine===chromium&&{args:['--no-sandbox','--disable-background-networking']}});
   try{
    const cases=[
      {name:'iPhone landscape',profile:devices['iPhone 13 landscape'],short:true},
      {name:'Android-width landscape',profile:{...devices['Pixel 7'],viewport:{width:915,height:412}},short:true},
      {name:'iPhone portrait',profile:devices['iPhone 13'],short:false,normalPosition:null},
      {name:'desktop',profile:{viewport:{width:1440,height:900}},short:false,normalPosition:'sticky'},
    ];
    for(const {name:mode,profile,short,normalPosition} of cases){
     const c=await browser.newContext({...profile,reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
     try {
      await useLocalLibrary(c,'Decklist viewport QA');
      await c.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
      const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(host.base+'#/list/gisa');
      const browse=p.getByRole('button',{name:/^Sol Ring.*open card detail/i});
      await browse.waitFor();
      const stack=p.locator('#decklist-head-stack');
      const before=await stack.evaluate(e=>({top:e.getBoundingClientRect().top,position:getComputedStyle(e).position,display:getComputedStyle(e).display}));
      await browse.scrollIntoViewIfNeeded();
      const after=await browse.evaluate(el=>{
       const main=el.closest('#listmain'),head=main.querySelector('#decklist-head-stack'),r=el.getBoundingClientRect();
       const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
       const dock=document.querySelector('#dock .cap-in')?.getBoundingClientRect();
       return {scrollTop:main.scrollTop,stackTop:head.getBoundingClientRect().top,stackBottom:head.getBoundingClientRect().bottom,cardY:y,dockTop:dock?.top,hit:el.contains(hit),overlap:hit?.closest('#decklist-head-stack')?.id??null};
      });
      console.log(name,mode,JSON.stringify({before,after}));
      if(short){
       assert(after.scrollTop>100,'The user must scroll on the short landscape screen');
       assert(after.stackTop<before.top-100,'The tall title/summary stack must make room by scrolling with the list');
       assert(after.hit&&after.cardY<after.dockTop,'The real card hit target must be reachable above the dock and not covered by the header');
      }else if(normalPosition)assert.equal(before.position,normalPosition,'regular desktop retains sticky presentation');
      else assert.equal(before.display,'contents','regular narrow portrait retains existing layout');
      await browse.click();
      const viewer=p.getByRole('dialog',{name:'Card viewer'});
      await viewer.locator('#vname').waitFor();
      assert.equal(await viewer.locator('#vname').textContent(),'Sol Ring');
      await viewer.getByRole('button',{name:'Close and return'}).click();
      await viewer.waitFor({state:'detached'});
      assert(await browse.isVisible());assert.deepEqual(errors,[]);
     } finally {await c.close();}
    }
   }finally{await browser.close();}
  }
 }finally{await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
