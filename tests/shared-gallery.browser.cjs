const a=require('node:assert/strict'),{chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT);
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 try{for(const engine of [chromium,webkit]){
 const br=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}:{});try{
 const ctx=await br.newContext({...devices[engine===chromium?'Pixel 7':'iPhone 13'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await useLocalLibrary(ctx,'Premium viewer QA');
 const origin=new URL(host.base).origin;
 await ctx.route('**/*',r=>{const url=new URL(r.request().url());return url.origin===origin?r.continue():url.hostname==='cards.scryfall.io'?r.fulfill({path:'img/sol-ring.webp',contentType:'image/webp'}):r.abort();});
 const p=await ctx.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
 const tile=p.getByRole('button',{name:/^Sol Ring.*open card detail/i});
 await tile.tap({force:true});
 const viewer=p.locator('.viewer .slot:not(.side) .hi.on').first();
 await viewer.waitFor(); await viewer.evaluate(i=>i.decode());
 const shot=await viewer.evaluate(i=>({src:i.currentSrc,data:i.dataset.viewerArt}));
 await viewer.tap({force:true});
 const dlg=p.getByRole('dialog',{name:'Enlarged card: Sol Ring'});
 await dlg.waitFor().catch(async e=>{console.error(shot,errors,await p.locator('.viewer').count(),await p.locator('.toast').allTextContents());throw e;});
 const att=await dlg.locator('canvas.lb-atmosphere').evaluate(c=>({hidden:c.hidden,w:c.width,h:c.height,bg:getComputedStyle(c.parentElement).backgroundColor,opacity:getComputedStyle(c.parentElement).opacity,src:new URL(c.__artSource,location.href).href}));
 const foreground=await dlg.locator(".lb-img").evaluate(i=>i.currentSrc);
 a.equal(att.hidden,false);a.equal(att.src,foreground);
 a.match(foreground,/\/img\/sol-ring(?:-lg)?\.webp$/);
 a.deepEqual([att.w,att.h,att.bg,att.opacity],[36,48,'rgb(20, 20, 20)','1']);
 if(engine===webkit)await p.screenshot({path:'/tmp/ec-gallery-open-webkit.png',scale:'css'});
 await dlg.getByRole('button',{name:'Close enlarged card'}).tap();
 await dlg.waitFor({state:'detached'});
 a.deepEqual(errors,[]);
 console.log(engine.name(),'390px exact foreground, single matte, reduced-motion navigation PASS');
 }finally{await br.close()}
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
