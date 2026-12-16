const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
const engine=process.argv[2]==='webkit'?webkit:chromium;
const fixture={
  id:'long',name:'Scroll fixture',kind:'test',cmd:['gandalf-the-white'],
  cards:{plains:96,'sol-ring':1,'arcane-signet':1,'swiftfoot-boots':1},pr:{},runs:[],notes:[],created:1,edited:1
};
(async()=>{
 const proxy=await localDenyProxy();
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(f,b)=>f==='/index.html'?stripNetworkHints(b.toString()):b});
 const browser=await engine.launch({proxy:{...proxy.proxy,bypass:'127.0.0.1,localhost'},
   ...(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}:{}),
 });
 try{
  for(const [width,height] of [[320,430],[412,630],[1280,570]]){
   const context=await browser.newContext({...(width<600?devices[engine===chromium?'Pixel 7':'iPhone 13']:{}),viewport:{width,height},
     reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await useLocalLibrary(context,'Scroll fixture',{decks:{long:fixture}});
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
    const page=await context.newPage();
    const native=(which)=>which.evaluate(el=>{
      const s=getComputedStyle(el), rail=getComputedStyle(el,'::-webkit-scrollbar');
      return [s.overflowY,s.scrollbarWidth,rail.display==="none",s.scrollbarColor];
    });
    await page.goto(server.base+'#/list/long');
    const main=page.locator('#app > main.screen');
    await main.waitFor();
    const approved=await native(main);
    assert.equal(approved[0],'auto');assert.notEqual(approved[1],'none');assert.equal(approved[2],false);
    for(const route of ['#/settings','#/tools','#/cards','#/new']){
      await page.goto(server.base+route);
      await main.waitFor();
      assert.deepEqual(await native(main),approved,route+' shares the Decklist scroll treatment');
    }
    await page.goto(server.base+'#/list/long');
    await main.waitFor();
    await page.getByRole('button',{name:'Open menu'}).click();
    const menu=page.getByRole('dialog',{name:'Menu'});
    const scroll=menu.locator('.dr-scroll'), close=menu.getByRole('button',{name:'Close menu'});
    assert.deepEqual(await native(scroll),approved,'sidebar uses the approved native scrollbar');
    assert.equal(await scroll.locator('[role=scrollbar]').count(),0,'no duplicate authored indicator');
    const before=await close.boundingBox();
    const dims=await scroll.evaluate(el=>[el.clientWidth,el.clientHeight,el.scrollWidth,el.scrollHeight]);
    await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
    const y=await scroll.evaluate(el=>el.scrollTop);
    assert(Math.abs(y-(dims[3]-dims[1]))<=1,'native scroll reaches correct proportional end');
    assert.deepEqual(await scroll.evaluate(el=>[el.clientWidth,el.clientHeight,el.scrollWidth,el.scrollHeight]),dims);
    assert.deepEqual(await close.boundingBox(),before,'menu controls do not move when entries scroll');
    await close.click();
    await menu.waitFor({state:'detached'});
    console.log(engine.name(),width,'Decklist and applicable shared routes, native sidebar scrollbar and stationary header PASS');
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();await proxy.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
