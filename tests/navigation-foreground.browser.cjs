/* DPR 3 desktop-emulated mobile Chromium/WPE only; not physical-device QA. */
const assert=require('node:assert/strict');
const {PNG}=require(process.env.EVERCRAFT_PNGJS||'pngjs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const engine=process.env.ENGINE==='webkit'?webkit:chromium;
const foreground=['.bar-row .brand .w','.bar-row>.ib:first-child svg','.bar-row .notify-bell svg','#dock .cap-in a[href="#/home"] svg'];
function bright(png,box){
  const set=new Set();
  for(let y=Math.floor(box.y*3);y<Math.ceil((box.y+box.height)*3);y++)
    for(let x=Math.floor(box.x*3);x<Math.ceil((box.x+box.width)*3);x++){
      const i=4*(y*png.width+x),d=png.data;
      if(d[i]>215&&d[i+1]>212&&d[i+2]>201)set.add(i);
    }
  return set;
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(n,b)=>n==='/index.html'?b.toString().replace(/<link\s+rel="preconnect"[^>]+>/gi,''):b});
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']}:{});
 try{
  const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:393,height:852},deviceScaleFactor:3,serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(ctx,'Foreground QA',{decks:{q:{id:'q',name:'Fixture Deck',kind:'personal',status:'draft',cmd:['gandalf-the-white'],cards:{'gandalf-the-white':1,plains:10},notes:[],pr:{},runs:[],newAt:{},visibility:'private',opened:Date.now()}}});
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(17000);
  const go=async route=>{await p.goto(host.base+'#/'+route,{waitUntil:'domcontentloaded'});await p.locator('main.screen').waitFor();};
  const assertPlanes=async()=>{
    const vals=await p.locator('#capin').evaluate(e=>[getComputedStyle(e).backdropFilter,getComputedStyle(e,'::before').backdropFilter,getComputedStyle(e,'::before').pointerEvents]);
    assert.equal(vals[0],'none','actual dock foreground plane must not become a backdrop root');
    assert.match(vals[1],/blur\([34]px\)/,'the original dock material is still painted');
    assert.equal(vals[2],'none','background may not eat pointer input');
  };
  await go('home');await p.locator('.primary-five-banner img').evaluate(i=>i.decode());await p.evaluate(()=>document.fonts.ready);
  await assertPlanes();
  await p.locator('main.screen').evaluate(e=>{e.scrollTop=180});await p.waitForFunction(()=>document.querySelector('#app>.bar').classList.contains('scrolled'));
  const capture=async key=>{
    const screenshot=await p.screenshot(process.env.SHOTS?{path:process.env.SHOTS+'-'+engine.name()+'-'+key+'.png'}:{});
    return PNG.sync.read(screenshot);
  };
  const boxes=await Promise.all(foreground.map(s=>p.locator(s).boundingBox()));
  const glass=await capture('glass');
  const solidStyle=await p.addStyleTag({content:'#app>.primary-header-frost,#dock .cap-in::before{background:#15191d!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'});
  const solid=await capture('solid');
  for(const [i,box] of boxes.entries()){
    const a=bright(glass,box),b=bright(solid,box);
    assert(b.size>100,foreground[i]+' must actually paint');
    const same=[...b].filter(k=>a.has(k)).length/b.size;
    assert(same>.985,foreground[i]+' retains foreground bright-core coverage '+same);
  }
  await solidStyle.evaluate(e=>e.remove());
  await go('deck/q');await assertPlanes();
  await go('list/q');await assertPlanes();
  assert(await p.locator('#app .bar[data-shell-chrome="deck"]').count(),'contextual toolbar remains independent');
  console.log(engine.name(),'DPR 3 painted foreground matches solid reference; primary and deck dock glass on the inert backing only');
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
